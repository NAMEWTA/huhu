import "./date-format-samples.css";
import { SettingsGroup, SettingsRow, Button, Select } from "@huhu/ui";
import { useId, useState } from "react";
import { t } from "../i18n/zh-CN.js";
import { useSettingsData } from "./settings-data.js";
import { workbenchTimeZoneOptions } from "./WorkbenchTimeZone.js";

export function DateTimePage() {
  const { s, update } = useSettingsData();
  const zoneId = useId();
  const [pending, setPending] = useState(false);
  const list = workbenchTimeZoneOptions(s.dateTime.zone);
  const changeZone = async (zone: string | null) => {
    setPending(true);
    try {
      await update({ dateTime: { zone } });
    } finally {
      setPending(false);
    }
  };
  const today = (z: string) => {
    try {
      return new Intl.DateTimeFormat("zh-CN", { timeZone: z, dateStyle: "full", timeStyle: "medium" }).format(
        new Date(),
      );
    } catch {
      return "";
    }
  };
  return (
    <div className="hu-settings-stack" data-testid="settings-datetime">
      <SettingsGroup title="工作台全局时区">
        <SettingsRow title={<label htmlFor={zoneId}>{t.settings.zone}</label>}>
          <div className="row">
            <Select
              id={zoneId}
              data-testid="settings-zone"
              value={s.dateTime.zone}
              disabled={pending}
              onChange={(event) => void changeZone(event.currentTarget.value)}
            >
              {list.map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </Select>
            <Button variant="ghost" disabled={pending} onClick={() => void changeZone(null)}>
              {t.settings.resetZone}
            </Button>
          </div>
        </SettingsRow>
        <div className="shell-date-format-samples">
          <div>
            <span>此刻</span>
            <code data-testid="settings-zone-now">{t.settings.todayIn(today(s.dateTime.zone))}</code>
          </div>
        </div>
      </SettingsGroup>
    </div>
  );
}
