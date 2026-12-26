import { type FrontmatterValue, inferType } from '@inkeep/open-knowledge-core/frontmatter/schema';
import { PropertyDisplayRow } from '@/components/PropertyDisplayRow';
import { ComplexValueWidget, isComplexValue, summarizeComplexValue, TYPE_ICON } from '@/components/PropertyWidgets';

import type { ReadonlyPropertyRowsProps } from '@/components/property-rows-contract';

export function ReadonlyPropertyRows({ rows }: ReadonlyPropertyRowsProps) {
  return <>{rows.map(({ id, ...row }) => <ReadonlyRow key={id} {...row} />)}</>;
}

export function ReadonlyRow({ keyName, value, hint }: { keyName: string; value: FrontmatterValue; hint?: string | undefined }) {
  const Icon = TYPE_ICON[inferType(value)];
  return (
    <PropertyDisplayRow
      icon={<Icon className="size-3.5" />}
      label={keyName}
      testId="readonly-property-row"
      dataKey={keyName}
    >
      <ReadonlyValue keyName={keyName} value={value} managed={Boolean(hint)} />
      {hint && <small className="text-muted-foreground">{hint}</small>}
    </PropertyDisplayRow>
  );
}

function ReadonlyValue({ keyName, value, managed }: { keyName: string; value: FrontmatterValue; managed: boolean }) {
  if (isComplexValue(value)) {
    return managed ? <code className="text-xs">{summarizeComplexValue(value)}</code> : <ComplexValueWidget keyName={keyName} value={value} />;
  }
  return (
    <div
      className="flex min-h-7 items-center px-2 py-1 text-sm break-words"
      data-testid="readonly-property-value"
      data-key={keyName}
    >
      {Array.isArray(value) ? value.flatMap((entry, index) => typeof entry === 'string' ? [
        <span key={index} className="rounded bg-muted px-1 me-1">{entry}</span>,
      ] : []) : String(value)}
    </div>
  );
}
