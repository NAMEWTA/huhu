import { t } from "../i18n/zh-CN.js";

const ruleColumns = ["类别", "例子", "位置", "可删除"] as const;

export function StorageRules() {
  return (
    <table className="hu-table shell-storage-rules" data-testid="storage-rules">
      <thead>
        <tr>
          {ruleColumns.map((label) => (
            <th key={label} scope="col">
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {t.settings.storage.rules.map(([category, example, location, removal]) => (
          <tr key={category}>
            <td>
              <span>{ruleColumns[0]}</span>
              <strong>{category}</strong>
            </td>
            <td>
              <span>{ruleColumns[1]}</span>
              {example}
            </td>
            <td>
              <span>{ruleColumns[2]}</span>
              <code>{location}</code>
            </td>
            <td>
              <span>{ruleColumns[3]}</span>
              {removal}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
