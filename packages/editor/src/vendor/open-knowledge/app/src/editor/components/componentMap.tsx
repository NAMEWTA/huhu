/**
 * Per-Precedent #30 the children of those unregistered components stay editable (wildcard
 * `hasChildren: true`).
 */
import { t } from '@lingui/core/macro';
import { mediaNodeView } from '../../../../../../rich/media-node-view';
import { Accordion } from './Accordion.tsx';
import { AlignBlock } from './AlignBlock.tsx';
import { Audio } from './Audio.tsx';
import { Callout } from './Callout.tsx';
import { createAtomicView } from './DeferredAtomicView.tsx';
import { Embed } from './Embed.tsx';
import { File } from './File.tsx';
import { Image } from './Image.tsx';
import { MathView } from './Math.tsx';
import { Mirror } from './Mirror.tsx';
import { MirrorSource } from './MirrorSource.tsx';
import { Tab } from './Tab.tsx';
import { Tabs } from './Tabs.tsx';

const pdf = createAtomicView(mediaNodeView(() => import('./Pdf.tsx')));
const video = createAtomicView(mediaNodeView(() => import('./Video.tsx')));
const board = createAtomicView(() => import('./ExcalidrawEmbed.tsx'));
const mermaid = createAtomicView(() => import('./Mermaid.tsx'));
export const MermaidLightbox = mermaid((module) => module.MermaidLightbox, { secondary: true });

function UnregisteredBadgeRender(props: { children?: React.ReactNode }) {
  return <div className="prose-no-margin">{props.children}</div>;
}

// biome-ignore lint/suspicious/noExplicitAny: Component props are heterogeneous across the canonical pack + transitional shim imports; no single prop type covers all
export const componentMap: Record<string, React.ComponentType<any>> = {
  Callout,
  img: Image,
  video: video((module) => module.Video),
  audio: Audio,
  Pdf: pdf((module) => module.Pdf),
  File,
  Embed,
  Excalidraw: board((module) => module.ExcalidrawEmbed),
  Accordion,
  // biome-ignore lint/suspicious/noExplicitAny: mirrors componentMap's heterogeneous prop shape
  Toggle: (props: any) => <Accordion {...props} title={props.title ?? t`Toggle`} />,
  HtmlAlignBlock: AlignBlock,
  Tabs,
  Tab,
  Math: MathView,
  MermaidFence: mermaid((module) => module.MermaidView),
  Mirror,
  MirrorSource,
  '*': UnregisteredBadgeRender,
};
