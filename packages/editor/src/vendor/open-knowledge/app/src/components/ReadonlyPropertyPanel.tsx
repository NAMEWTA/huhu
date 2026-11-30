import { readFmKeys, readFmRegionWithError } from '@inkeep/open-knowledge-core/bridge';
import { type FrontmatterValue, inferType } from '@inkeep/open-knowledge-core/frontmatter/schema';
import type { ReactNode } from "react";
import { Trans } from '@lingui/react/macro';
import { PropertyDisclosure } from '@/components/PropertyDisclosure';
import { PropertyDisplayRow } from '@/components/PropertyDisplayRow';
import { ComplexValueWidget, isComplexValue, summarizeComplexValue, TYPE_ICON } from '@/components/PropertyWidgets';

export function ReadonlyPropertyPanel({ text, heading, managedKeys, managedHint }: { text: string; heading?: ReactNode; managedKeys?: readonly string[]; managedHint?: string }) {
  const { map } = readFmRegionWithError(text);
  const orderedKeys = readFmKeys(text);
  const renderKeys = orderedKeys.length > 0 ? orderedKeys : Object.keys(map);
  if (renderKeys.length === 0) return null;

  return (
    <PropertyDisclosure
      title={heading ?? <Trans>Properties</Trans>}
      count={renderKeys.length}
      testId="readonly-property-panel"
      className="pt-4"
    >
      {renderKeys.map((key, idx) => {
        const value = map[key];
        if (value === undefined) return null;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: position-aware key for dup-name rows (matches PropertyPanel).
          <ReadonlyRow key={`${key}-${idx}`} keyName={key} value={value} hint={managedKeys?.includes(key) ? managedHint : undefined} />
        );
      })}
    </PropertyDisclosure>
  );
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
