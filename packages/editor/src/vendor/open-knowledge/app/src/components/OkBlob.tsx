import { controlMotion, MOTION_TOKENS, useContainingDialogActive, useMotionPolicy } from '@huhu/ui';
import { type CSSProperties, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../lib/utils';
import { MASCOT_OUTLINE_PATH } from './mascot-outline';
import './ok-blob.css';
import {
  type ActiveClickLevel,
  type ClickLevel,
  type FireworkParticle,
  generateFireworkParticles,
  IDLE_RESET_MS,
  nextClickLevel,
} from './ok-blob-logic';

interface OkBlobProps {
  'aria-label'?: string;
  size?: number;
  className?: string;
  style?: CSSProperties;
  trackMouse?: boolean;
  variant?: 'default' | 'sleeping';
  celebrateSignal?: number;
  onRage?: () => void;
}

const MAX_EYE_OFFSET = 1.8;

const EYE_DIST_SCALE = 90;

const MAX_HEAD_ROTATION = 16;

const HEAD_DIST_SCALE = 380;

const EYE_PARALLAX_FACTOR = 0.025;

const HEAD_LERP = 0.1;
const EYE_LERP = 0.18;

const PERSPECTIVE_PX = 400;

const LEFT_EYE_CX = 9.2736;
const RIGHT_EYE_CX = 18.1799;
const EYE_CY = 14.5244;

const HAPPY_EYE_GEOMETRY: Record<ActiveClickLevel, { halfWidth: number; apexLift: number }> = {
  1: { halfWidth: 1.5, apexLift: 2.2 },
  2: { halfWidth: 1.4, apexLift: 2.6 },
  3: { halfWidth: 1.25, apexLift: 3.0 },
};

function happyEyeArc(cx: number, level: ActiveClickLevel): string {
  const { halfWidth, apexLift } = HAPPY_EYE_GEOMETRY[level];
  return `M${cx - halfWidth} ${EYE_CY + 0.3} Q${cx} ${EYE_CY - apexLift}, ${cx + halfWidth} ${EYE_CY + 0.3}`;
}

function sleepingEyeArc(cx: number): string {
  const halfWidth = 1.5;
  const dip = 1.4;
  const endpointLift = 0.3;
  return `M${cx - halfWidth} ${EYE_CY - endpointLift} Q${cx} ${EYE_CY + dip}, ${cx + halfWidth} ${EYE_CY - endpointLift}`;
}

// The expression is drawn within the SVG, not a transition on the host control.
// Mounting a new drawing must start at the current SVG clock (e.g. a late click).
function startDrawing(node: SVGElement | null) {
  if (node && 'beginElementAt' in node && typeof node.beginElementAt === 'function') {
    node.beginElementAt(Number(node.dataset.delay) / 1000);
  }
}

// Each decorative sequence plays once, including the staggered sleeping letters.
function timing(ms: number, keyTimes: string, delay = 0, ease: string = MOTION_TOKENS.easeOut) {
  const spline = ease.slice('cubic-bezier('.length, -1);
  return {
    ref: startDrawing,
    begin: 'indefinite',
    'data-delay': delay,
    dur: `${ms}ms`,
    keyTimes,
    calcMode: 'spline',
    keySplines: Array(keyTimes.split(';').length - 1).fill(spline).join(';'),
  };
}

const BOUNCE = {
  1: { ...timing(500, '0;.2;.45;.7;1'), values: '1 1;1.08 .9;.96 1.06;1.01 .98;1 1' },
  2: { ...timing(550, '0;.2;.45;.7;1'), values: '1 1;1.13 .84;.93 1.1;1.02 .97;1 1' },
  3: { ...timing(650, '0;.18;.42;.65;.85;1'), values: '1 1;1.2 .76;.88 1.16;1.03 .96;.99 1.02;1 1' },
};

const BLINK_DELAY = 1680;
const SQUISH = {
  ...timing(480, '0;.25;.625;1', BLINK_DELAY, MOTION_TOKENS.easeInOut),
  values: '1 1;1.02 .97;.99 1.02;1 1',
};
const BREATHE = {
  ...timing(4800, '0;.5;1', 0, MOTION_TOKENS.easeInOut),
  values: '1 1;1.01 .985;1 1',
};

function Spark({ particle: p }: { particle: FireworkParticle }) {
  const ink: CSSProperties & { '--ok-spark-ink': string } = { '--ok-spark-ink': p.color };
  const flight = timing(p.duration, '0;.12;.7;1', p.delay);
  const end = `${p.dx} ${p.dy}`;
  return (
    <g transform={`translate(${15 + p.originDx} ${15 + p.originDy})`}>
      <g>
        <animateTransform
          attributeName="transform"
          type="translate"
          values={`0 0;${p.dx * 0.22} ${p.dy * 0.22};${end};${end}`}
          {...flight}
        />
        <circle r={p.size} style={ink} opacity={0} className="ok-blob-firework">
          <animate attributeName="opacity" values="0;1;.7;0" {...flight} />
          <animateTransform attributeName="transform" type="scale" values=".2;1.35;.7;.1" {...flight} />
        </circle>
      </g>
    </g>
  );
}

function SleepLetter({ x, y, delay, moving }: { x: number; y: number; delay: number; moving: boolean }) {
  const drift = timing(2400, '0;1', delay);
  return (
    <g>
      {moving && <animateTransform attributeName="transform" type="translate" values="0 0;3 -6" {...drift} />}
      <text x={x} y={y} className="ok-blob-z" opacity={0.7}>
        z
        {moving && (
          <>
            <animate attributeName="opacity" values="0;.85;0" {...timing(2400, '0;.2;1', delay)} />
            <animateTransform attributeName="transform" type="scale" values=".7;1.1" {...drift} />
          </>
        )}
      </text>
    </g>
  );
}

export function OkBlob({
  'aria-label': label,
  size = 48,
  className,
  style,
  trackMouse = true,
  variant = 'default',
  celebrateSignal = 0,
  onRage,
}: OkBlobProps) {
  const wrapperRef = useRef<HTMLSpanElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const eyesGroupRef = useRef<SVGGElement>(null);
  const eyeOffsetRef = useRef({ x: 0, y: 0 });
  const [clickLevel, setClickLevel] = useState<ClickLevel>(0);
  const [clickSeq, setClickSeq] = useState(0);
  const [bounce, setBounce] = useState(false);
  const [burstSeq, setBurstSeq] = useState(0);
  const [particles, setParticles] = useState<FireworkParticle[]>([]);
  const burstStartedAtRef = useRef(0);
  const lastClickTimeRef = useRef<number>(0);
  const decayTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isSleeping = variant === 'sleeping';

  const { reduced } = useMotionPolicy();
  const dialogActive = useContainingDialogActive();
  const [visible, setVisible] = useState(() => typeof document !== 'undefined' && !document.hidden);
  const active = visible && dialogActive;
  const moving = active && !reduced;

  useEffect(() => {
    const update = () => setVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    update();
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  function handleClick() {
    if (isSleeping || !active) return;
    const now = performance.now();
    const level = nextClickLevel(clickLevel, now - lastClickTimeRef.current);
    lastClickTimeRef.current = now;
    if (level === 3) onRage?.();
    express(level, level === 3 && particles.length > 0 && now - burstStartedAtRef.current < IDLE_RESET_MS);
  }

  function express(level: ActiveClickLevel, sustaining = false) {
    setClickLevel(level);
    setBounce(moving);
    setClickSeq((prev) => prev + 1);
    if (!sustaining) {
      setParticles(moving ? generateFireworkParticles(level) : []);
      if (level === 3) {
        burstStartedAtRef.current = performance.now();
        setBurstSeq((prev) => prev + 1);
      }
    }
    clearTimeout(decayTimerRef.current);
    decayTimerRef.current = setTimeout(() => {
      setClickLevel(0);
      setParticles([]);
    }, IDLE_RESET_MS);
  }

  useEffect(() => () => clearTimeout(decayTimerRef.current), []);

  useEffect(() => {
    if (active && !isSleeping) {
      if (!moving) {
        setBounce(false);
        setParticles([]);
      }
      return;
    }
    clearTimeout(decayTimerRef.current);
    setClickLevel(0);
    setParticles([]);
  }, [active, moving, isSleeping]);

  const celebrate = useEffectEvent(() => {
    if (active) express(3);
  });
  useEffect(() => {
    if (celebrateSignal !== 0 && !isSleeping) celebrate();
  }, [celebrateSignal, isSleeping]);

  useEffect(() => {
    if (!trackMouse || isSleeping || !moving) return;

    let mouseX = 0;
    let mouseY = 0;
    let hasMouseMoved = false;
    let currentRotX = 0;
    let currentRotY = 0;
    let currentEyeX = 0;
    let currentEyeY = 0;
    let raf = 0;

    const LERP_SETTLED_THRESHOLD = 0.01;

    function scheduleFrame() {
      if (raf === 0) raf = requestAnimationFrame(frame);
    }

    function onMouseMove(e: MouseEvent) {
      mouseX = e.clientX;
      mouseY = e.clientY;
      hasMouseMoved = true;
      scheduleFrame();
    }

    function frame() {
      raf = 0;
      const svg = svgRef.current;
      const wrapper = wrapperRef.current;
      if (!svg || !wrapper) {
        scheduleFrame();
        return;
      }
      const moved = hasMouseMoved;
      hasMouseMoved = false;

      const rect = svg.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height * 0.48;

      const dx = mouseX - centerX;
      const dy = mouseY - centerY;
      const dist = Math.hypot(dx, dy);

      const normX = Math.max(-1, Math.min(1, dx / HEAD_DIST_SCALE));
      const normY = Math.max(-1, Math.min(1, dy / HEAD_DIST_SCALE));
      const targetRotX = -normY * MAX_HEAD_ROTATION;
      const targetRotY = normX * MAX_HEAD_ROTATION;
      let targetEyeX = 0;
      let targetEyeY = 0;
      if (dist >= 1) {
        const scale = Math.min(dist / EYE_DIST_SCALE, 1) * MAX_EYE_OFFSET;
        targetEyeX = (dx / dist) * scale;
        targetEyeY = (dy / dist) * scale;
      }

      const settled =
        Math.abs(targetRotX - currentRotX) < LERP_SETTLED_THRESHOLD &&
        Math.abs(targetRotY - currentRotY) < LERP_SETTLED_THRESHOLD &&
        Math.abs(targetEyeX - currentEyeX) < LERP_SETTLED_THRESHOLD &&
        Math.abs(targetEyeY - currentEyeY) < LERP_SETTLED_THRESHOLD;
      if (!moved && settled) return;
      scheduleFrame();

      currentRotX += (targetRotX - currentRotX) * HEAD_LERP;
      currentRotY += (targetRotY - currentRotY) * HEAD_LERP;
      wrapper.style.transform = `perspective(${PERSPECTIVE_PX}px) rotateX(${currentRotX.toFixed(3)}deg) rotateY(${currentRotY.toFixed(3)}deg)`;

      currentEyeX += (targetEyeX - currentEyeX) * EYE_LERP;
      currentEyeY += (targetEyeY - currentEyeY) * EYE_LERP;
      const parallaxX = currentRotY * EYE_PARALLAX_FACTOR;
      const parallaxY = -currentRotX * EYE_PARALLAX_FACTOR;
      const ox = currentEyeX + parallaxX;
      const oy = currentEyeY + parallaxY;
      eyeOffsetRef.current.x = ox;
      eyeOffsetRef.current.y = oy;
      eyesGroupRef.current?.setAttribute(
        'transform',
        `translate(${ox.toFixed(3)} ${oy.toFixed(3)})`,
      );
    }

    document.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => {
      document.removeEventListener('mousemove', onMouseMove);
      if (raf !== 0) cancelAnimationFrame(raf);
      raf = 0;
      if (wrapperRef.current) wrapperRef.current.style.transform = '';
      eyeOffsetRef.current = { x: 0, y: 0 };
      eyesGroupRef.current?.removeAttribute('transform');
    };
  }, [trackMouse, isSleeping, moving]);

  useLayoutEffect(() => {
    const g = eyesGroupRef.current;
    if (!g) return;
    const { x, y } = eyeOffsetRef.current;
    g.setAttribute('transform', `translate(${x.toFixed(3)} ${y.toFixed(3)})`);
  });

  const isClicked = clickLevel > 0;
  const activeLevel: ActiveClickLevel = isClicked ? (clickLevel as ActiveClickLevel) : 1;

  return (
    <span ref={wrapperRef} className={cn('ok-blob-3d-wrapper', className)} style={style}>
      <svg
        ref={svgRef}
        width={size}
        height={size}
        viewBox="0 0 30 30"
        fill="none"
        overflow="visible"
        xmlns="http://www.w3.org/2000/svg"
        className={isSleeping ? 'cursor-default' : 'cursor-pointer'}
        role={label ? 'img' : undefined}
        aria-label={label}
        aria-hidden={label ? undefined : true}
        onClick={handleClick}
        onMouseDown={(e) => e.preventDefault()}
      >
        <g key={`body-${clickSeq}`} className="ok-blob-group">
          {moving && isClicked && bounce && (
            <animateTransform attributeName="transform" type="scale" {...BOUNCE[activeLevel]} />
          )}
          <path d={MASCOT_OUTLINE_PATH} className="ok-blob-body">
            {moving && (
              <animateTransform
                key={variant}
                attributeName="transform"
                type="scale"
                {...(isSleeping ? BREATHE : SQUISH)}
              />
            )}
          </path>
          <g ref={eyesGroupRef}>
            {[LEFT_EYE_CX, RIGHT_EYE_CX].map((cx, i) => (
              <g key={cx}>
                <ellipse
                  cx={cx}
                  cy={EYE_CY}
                  rx={1.2722}
                  ry={1.9083}
                  className={cn('ok-blob-eye', (isClicked || isSleeping) && 'ok-blob-eye-hidden')}
                >
                  {moving && !isSleeping && (
                    <animateTransform
                      attributeName="transform"
                      type="scale"
                      values="1 1;1 .05;1 .05;1 1"
                      {...timing(360, '0;.333;.667;1', BLINK_DELAY + i * 40, MOTION_TOKENS.easeInOut)}
                    />
                  )}
                </ellipse>
                <path
                  d={isSleeping ? sleepingEyeArc(cx) : happyEyeArc(cx, activeLevel)}
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  fill="none"
                  className={cn(
                    isSleeping ? 'ok-blob-sleeping-eye' : 'ok-blob-happy-eye',
                    !isSleeping && !isClicked && 'ok-blob-eye-hidden',
                    moving && !isSleeping && controlMotion.opacity,
                  )}
                />
              </g>
            ))}
          </g>
        </g>
        {isSleeping && (
          <>
            <SleepLetter x={21} y={7} delay={0} moving={moving} />
            <SleepLetter x={26} y={2} delay={1200} moving={moving} />
          </>
        )}
        {moving && !isSleeping && particles.length > 0 && (
          <g key={`firework-${burstSeq}`} data-slot="ok-blob-burst">
            {particles.map((particle) => (
              <Spark key={particle.id} particle={particle} />
            ))}
          </g>
        )}
      </svg>
    </span>
  );
}
