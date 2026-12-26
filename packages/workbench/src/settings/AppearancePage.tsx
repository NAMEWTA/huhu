import { APPEARANCE_DENSITIES, SettingsSchema } from "@huhu/contracts";
import { Button, ContentButton } from "@huhu/ui/controls";
import { Segmented, SettingsGroup, SettingsRow, resolveMode, useWorkbenchFeedback } from "@huhu/ui";
import { themeList, type ThemeId } from "@huhu/ui/theme-catalog";
import { ArrowUpRight, Check, House, ListTodo, Moon, NotebookPen, Plus, RotateCcw, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import type { ModuleProps } from "../contributions.js";
import { t } from "../i18n/zh-CN.js";
import { RangeField } from "./RangeField.js";
import { requireRangeWrites, useSettingsData } from "./settings-data.js";
import "./appearance.css";

const prefersDark = (): boolean =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;

/** 主题预览卡：用局部 data-theme / data-mode 套用对应主题，渲染一个迷你工作台；不使用任何硬编码的预览色。 */
function ThemeMini({ theme, mode }: { theme: ThemeId; mode: "light" | "dark" }) {
  return (
    <span className="shell-theme-sample" data-theme={theme} data-mode={mode} aria-hidden>
      <span className="shell-theme-sample-rail">
        <House />
        <NotebookPen />
        <ListTodo />
      </span>
      <span className="shell-theme-sample-page">
        <i />
        <i />
        <i />
        <Plus size={16} strokeWidth={3} />
      </span>
    </span>
  );
}

/** 外观：主题（Claude / Apple / Notion / Vercel）、明暗、字号、密度、动效、导航宽度。 */
export function AppearancePage({ onNavigate }: Pick<ModuleProps, "onNavigate">) {
  const data = useSettingsData();
  const { s, updateAppearance, previewAppearance, cancelAppearancePreview, densitySave } = data;
  const rangeWrites = requireRangeWrites(data);
  const a = s.appearance;
  const feedback = useWorkbenchFeedback();
  const [resetting, setResetting] = useState(false);
  // 预览卡的明暗跟随当前设置；选“跟随系统”时随系统变化
  const [dark, setDark] = useState(prefersDark);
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
      <SettingsGroup title="颜色模式">
        <SettingsRow title="外观模式" description="侧栏、按钮和菜单随主题一起切换。">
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
      </SettingsGroup>
      <section className="shell-theme-picker">
        <h2>使用主题</h2>
        <div className="shell-theme-options" role="group" aria-label={t.settings.theme}>
          {themeList().map((th) => (
            <ContentButton
              key={th.id}
              variant="sample"
              aria-pressed={a.theme === th.id}
              aria-label={`${t.settings.theme} ${th.name}`}
              data-testid={`theme-${th.id}`}
              onClick={() => void updateAppearance({ theme: th.id })}
            >
              <ThemeMini theme={th.id} mode={mode} />
              <strong className="shell-theme-option-name">
                {th.name}
                {a.theme === th.id ? <Check size={16} aria-hidden /> : null}
              </strong>
              <small className="shell-theme-option-description">{th.description}</small>
            </ContentButton>
          ))}
        </div>
      </section>
      <SettingsGroup title="字体与密度">
        <SettingsRow title={t.settings.density} description={t.settings.densityNote}>
          <div className="shell-appearance-density-control">
            <Segmented
              label={t.settings.density}
              value={densitySave?.phase === "pending" ? densitySave.value : a.density}
              options={APPEARANCE_DENSITIES.map((value) => ({ value, label: t.settings.densityOptions[value] }))}
              onChange={(density) => void updateAppearance({ density })}
            />
            <p
              className="shell-appearance-density-status"
              data-error={densitySave?.phase === "error" || undefined}
              role="status"
            >
              {densitySave?.phase === "error"
                ? t.settings.densitySaveFailed(densitySave.message)
                : densitySave?.phase === "saved"
                  ? t.settings.densitySaved
                  : null}
            </p>
          </div>
        </SettingsRow>
        <SettingsRow title={t.settings.fontSize} description="从 12 到 18 px。">
          <RangeField
            label={t.settings.fontSize}
            value={a.fontSize}
            writeOwner={rangeWrites.owner}
            {...(rangeWrites.publication && {
              publication: {
                sequence: rangeWrites.publication.sequence,
                value: rangeWrites.publication.settings.appearance.fontSize,
              },
            })}
            min={12}
            max={18}
            onPreview={(n) => previewAppearance("fontSize", n)}
            onCancel={() => cancelAppearancePreview("fontSize")}
            onCommit={(fontSize) => rangeWrites.commit("fontSize", fontSize)}
          />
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
        <SettingsRow title={t.settings.navWidth} description="调整模块二级导航的默认宽度。">
          <RangeField
            label={t.settings.navWidth}
            value={a.navWidth}
            writeOwner={rangeWrites.owner}
            {...(rangeWrites.publication && {
              publication: {
                sequence: rangeWrites.publication.sequence,
                value: rangeWrites.publication.settings.appearance.navWidth,
              },
            })}
            min={176}
            max={300}
            step={4}
            onPreview={(n) => previewAppearance("navWidth", n)}
            onCancel={() => cancelAppearancePreview("navWidth")}
            onCommit={(navWidth) => rangeWrites.commit("navWidth", navWidth)}
          />
        </SettingsRow>
      </SettingsGroup>
      <div className="shell-appearance-actions">
        <Button
          icon={RotateCcw}
          controlSize="compact"
          loading={resetting}
          onClick={async () => {
            setResetting(true);
            try {
              if (await updateAppearance(SettingsSchema.shape.appearance.parse(undefined))) {
                feedback("已恢复默认外观", "success", {
                  action: { label: "撤销", onClick: () => void updateAppearance(a) },
                });
              }
            } finally {
              setResetting(false);
            }
          }}
        >
          {t.settings.reset}
        </Button>
        {onNavigate && (
          <Button variant="ghost" icon={ArrowUpRight} controlSize="compact" onClick={() => onNavigate("home")}>
            查看工作台
          </Button>
        )}
      </div>
    </div>
  );
}
