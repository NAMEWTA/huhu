import { readFmKeys, readFmRegionWithError } from '@inkeep/open-knowledge-core/bridge';
import { Trans } from '@lingui/react/macro';
import type { ComponentType, ReactNode } from 'react';
import { PropertyDisclosure } from '@/components/PropertyDisclosure';
import type { PropertyKeys, ReadonlyPropertyRowsProps } from '@/components/property-rows-contract';

export interface ReadonlyPropertyPanelProps {
  text: string;
  heading?: ReactNode;
  managedKeys?: PropertyKeys;
  managedHint?: string;
}

export function ReadonlyPropertyPanelController({
  text, heading, managedKeys, managedHint, Rows,
}: ReadonlyPropertyPanelProps & { Rows: ComponentType<ReadonlyPropertyRowsProps> }) {
  const { map } = readFmRegionWithError(text);
  const orderedKeys = readFmKeys(text);
  const renderKeys = orderedKeys.length > 0 ? orderedKeys : Object.keys(map);
  if (renderKeys.length === 0) return null;
  const locked = typeof managedKeys === 'function' ? managedKeys(readFmRegionWithError) : managedKeys;
  const rows: ReadonlyPropertyRowsProps['rows'] = renderKeys.flatMap((key, idx) => {
    const value = map[key];
    return value === undefined ? [] : [{
      id: `${key}-${idx}`, keyName: key, value,
      hint: locked?.includes(key) ? managedHint : undefined,
    }];
  });
  return (
    <PropertyDisclosure
      title={heading ?? <Trans>Properties</Trans>}
      count={renderKeys.length}
      testId="readonly-property-panel"
      className="pt-4"
    >
      <Rows rows={rows} />
    </PropertyDisclosure>
  );
}
