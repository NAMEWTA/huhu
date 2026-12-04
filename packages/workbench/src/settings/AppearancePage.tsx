import { APPEARANCE_DENSITIES, SettingsSchema } from "@huhu/contracts";
import { Button, Segmented, SettingsGroup, SettingsRow, THEMES, resolveMode, themeList, type ThemeId } from "@huhu/ui";
import { Check, Moon, Sun } from "lucide-react";
import { useEffect, useId, useState, type KeyboardEvent } from "react";
import { t } from "../i18n/zh-CN.js";
import { RangeField } from "./RangeField.js";
import { useSettingsData } from "./SettingsModule.js";
import "./appearance.css";

const prefersDark = (): boolean => typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;

function moveDensityFocus(event: KeyboardEvent<HTMLFieldSetElement>) {
  const { key, currentTarget, target } = event;
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key) || !(target instanceof HTMLInputElement)) return;
  const radios = [...currentTarget.querySelectorAll<HTMLInputElement>('input[type="radio"]:enabled')];
  const index = radios.indexOf(target);
  if (index < 0) return;
  const forward = key === "ArrowDown" || key === (getComputedStyle(currentTarget).direction === "rtl" ? "ArrowLeft" : "ArrowRight");
  const next = radios[(index + (forward ? 1 : -1) + radios.length) % radios.length]!;
  event.preventDefault();
  next.focus();
  next.click();
}

/** 主题预览卡：用局部 data-theme / data-mode 套用对应主题，渲染一个迷你工作台；不使用任何硬编码的预览色。 */
function ThemeMini({ theme, mode }: { theme: ThemeId; mode: "light" | "dark" }) {
  return (
    <div className="shell-theme-mini" data-theme={theme} data-mode={mode} aria-hidden>
      <div className="shell-theme-mini-side">
        <i />
        <i />
        <i />
      </div>
      <div className="shell-theme-mini-main">
        <strong>{THEMES[theme].name}</strong>
        <span />
        <span />
        <div className="shell-theme-mini-row">
          <b>主按钮</b>
          <em>标签</em>
        </div>
      </div>
    </div>
  );
}

/** 外观：主题（Claude / Apple / Notion / Vercel）、明暗、字号、密度、动效、导航宽度。 */
export function AppearancePage() {
  const { s, updateAppearance, densitySave } = useSettingsData();
  const a = s.appearance;
  const densityName = useId();
  // 预览卡的明暗跟随当前设置；选“跟随系统”时随系统变化
  const [dark, setDark] = useState(prefersDark());
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const q = window.matchMedia("(prefers-color-scheme: dark)");
    const on = () => setDark(q.matches);
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  const mode = resolveMode(a.mode, dark);
  return (
    <div className="shell-appearance hu-settings-stack" data-testid="settings-appearance">
      <SettingsGroup title="主题与色彩">
        <SettingsRow title="明暗" description="日期弹层、表格与编辑区域同步切换。">
          <Segmented
            label={t.settings.mode}
            value={a.mode}
            onChange={(v) => void updateAppearance({ mode: v })}
            options={[
              { value: "system", label: t.settings.modeSystem },
              { value: "light", label: t.settings.modeLight, icon: Sun },
              { value: "dark", label: t.settings.modeDark, icon: Moon },
            ]}
          />
        </SettingsRow>
        <SettingsRow title="使用主题" description="调整面板、边界和焦点反馈。" fullWidth>
          <div className="shell-theme-options" role="group" aria-label={t.settings.theme}>
            {themeList().map((th) => (
              <button
                key={th.id}
                type="button"
                className={`shell-theme-option ${a.theme === th.id ? "selected" : ""}`}
                aria-pressed={a.theme === th.id}
                aria-label={`${t.settings.theme} ${th.name}`}
                data-testid={`theme-${th.id}`}
                onClick={() => void updateAppearance({ theme: th.id })}
              >
                <ThemeMini theme={th.id} mode={mode} />
                <strong>
                  {th.name}
                  {a.theme === th.id ? <Check size={14} aria-hidden /> : null}
                </strong>
                <small>{th.description}</small>
              </button>
            ))}
          </div>
        </SettingsRow>
      </SettingsGroup>
      <SettingsGroup title="字体与密度">
        <SettingsRow title={t.settings.density} description={t.settings.densityNote}>
          <div className="appearance-density-control">
            <fieldset className="appearance-density" onKeyDown={moveDensityFocus}>
              <legend>{t.settings.density}</legend>
              {APPEARANCE_DENSITIES.map((density) => (
                <label key={density} className="appearance-density-option">
                  <input type="radio" name={densityName} value={density} checked={(densitySave?.phase === "pending" ? densitySave.value : a.density) === density} onChange={() => void updateAppearance({ density })} />
                  <span>{t.settings.densityOptions[density]}</span>
                </label>
              ))}
            </fieldset>
            <p className={densitySave?.phase === "error" ? "appearance-density-status hu-field-error" : "appearance-density-status"} role="status">
              {densitySave?.phase === "error" ? t.settings.densitySaveFailed(densitySave.message) : densitySave?.phase === "saved" ? t.settings.densitySaved : null}
            </p>
          </div>
        </SettingsRow>
        <SettingsRow title={t.settings.fontSize} description="按外观选择 12 至 18 px。">
          <RangeField label={t.settings.fontSize} value={a.fontSize} min={12} max={18} onCommit={(n) => void updateAppearance({ fontSize: n })} />
        </SettingsRow>
        <SettingsRow title={t.settings.motion} description="跟随系统或减少动态效果。系统要求减少时，标准模式也会遵循。">
          <Segmented
            label={t.settings.motion}
            value={a.motion}
            onChange={(v) => void updateAppearance({ motion: v })}
            options={[
              { value: "system", label: t.settings.motionSystem },
              { value: "standard", label: t.settings.motionStandard },
              { value: "reduced", label: t.settings.motionReduced },
            ]}
          />
        </SettingsRow>
        <SettingsRow title={t.settings.navWidth} description="仅影响此类分类导航，不增加重复栏位。">
          <RangeField label={t.settings.navWidth} value={a.navWidth} min={176} max={300} step={4} onCommit={(n) => void updateAppearance({ navWidth: n })} />
        </SettingsRow>
        <div className="row">
          <Button variant="ghost" onClick={() => void updateAppearance(SettingsSchema.shape.appearance.parse(undefined))}>
            {t.settings.reset}
          </Button>
        </div>
      </SettingsGroup>
    </div>
  );
}
