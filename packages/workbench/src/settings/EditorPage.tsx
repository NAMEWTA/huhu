import { SettingsGroup, SettingsRow, Button, ChoiceSwitch, Select, useWorkbenchFeedback } from "@huhu/ui";
import { SettingsSchema } from "@huhu/contracts";
import { NotebookPen } from "lucide-react";
import { useState } from "react";
import { RangeField } from "./RangeField.js";
import { t } from "../i18n/zh-CN.js";
import { requireRangeWrites, useSettingsData } from "./settings-data.js";

export function EditorPage() {
  const data = useSettingsData();
  const { s, update } = data;
  const rangeWrites = requireRangeWrites(data);
  const e = s.editor;
  const set = (patch: Record<string, unknown>) => update({ editor: patch });
  const feedback = useWorkbenchFeedback();
  const [resetting, setResetting] = useState(false);
  async function reset() {
    setResetting(true);
    try {
      if (await set(SettingsSchema.shape.editor.parse(undefined))) {
        feedback("已恢复默认编辑器设置", "success", { action: { label: "撤销", onClick: () => void set(e) } });
      }
    } finally {
      setResetting(false);
    }
  }
  return (
    <div data-testid="settings-editor">
      <SettingsGroup title="阅读与编辑">
        <SettingsRow title={<label htmlFor="knowledge-editor-language">知识库编辑器语言</label>}>
          <Select
            id="knowledge-editor-language"
            value={e.knowledgeLocale}
            onChange={(ev) => void set({ knowledgeLocale: ev.target.value })}
          >
            <option value="zh-Hans" lang="zh-Hans">
              简体中文
            </option>
            <option value="en" lang="en">
              English
            </option>
          </Select>
        </SettingsRow>
        <SettingsRow title={t.settings.editorFontSize} description="同步到 Markdown 编辑与阅读区域。">
          <RangeField
            label={t.settings.editorFontSize}
            value={e.fontSize}
            writeOwner={rangeWrites.owner}
            {...(rangeWrites.publication && {
              publication: {
                sequence: rangeWrites.publication.sequence,
                value: rangeWrites.publication.settings.editor.fontSize,
              },
            })}
            min={14}
            max={20}
            onCommit={(n) => rangeWrites.commit("editorFontSize", n)}
          />
        </SettingsRow>
        <SettingsRow title={t.settings.editorLineHeight} description="调整阅读节奏。">
          <Select
            aria-label={t.settings.editorLineHeight}
            value={String(e.lineHeight)}
            onChange={(ev) => void set({ lineHeight: Number(ev.target.value) })}
          >
            {[1.5, 1.65, 1.8, 2].map((v) => (
              <option key={v} value={String(v)}>
                {v.toFixed(v === 1.65 ? 2 : 1)}
              </option>
            ))}
          </Select>
        </SettingsRow>
        <SettingsRow title={t.settings.editorWidth} description="阅读区域的最大宽度。">
          <Select
            aria-label={t.settings.editorWidth}
            value={e.readableWidth}
            onChange={(ev) => void set({ readableWidth: ev.target.value })}
          >
            <option value="680">680</option>
            <option value="760">760</option>
            <option value="880">880</option>
            <option value="full">{t.settings.widthFull}</option>
          </Select>
        </SettingsRow>
        <SettingsRow title={t.settings.autosave} description={t.settings.autosaveNote}>
          <ChoiceSwitch checked={e.autosave} onChange={(v) => set({ autosave: v })} label={t.settings.autosave} />
        </SettingsRow>
        <SettingsRow title={t.settings.lineNumbers} description="只影响 Markdown 源码视图。">
          <ChoiceSwitch
            checked={e.lineNumbers}
            onChange={(v) => set({ lineNumbers: v })}
            label={t.settings.lineNumbers}
          />
        </SettingsRow>
        <SettingsRow title={t.settings.spellcheck} description="使用浏览器当前语言的拼写检查。">
          <ChoiceSwitch checked={e.spellcheck} onChange={(v) => set({ spellcheck: v })} label={t.settings.spellcheck} />
        </SettingsRow>
        {typeof window !== "undefined" && "huhuHost" in window ? (
          <SettingsRow title={t.settings.linkPreviews} description={t.settings.linkPreviewsNote}>
            <ChoiceSwitch
              checked={e.linkPreviews}
              onChange={(v) => set({ linkPreviews: v })}
              label={t.settings.linkPreviews}
            />
          </SettingsRow>
        ) : null}
        <div className="row">
          <Button icon={NotebookPen} variant="ghost" loading={resetting} onClick={() => void reset()}>
            {t.settings.resetEditor}
          </Button>
        </div>
      </SettingsGroup>
    </div>
  );
}
