import { ReadonlyPropertyPanelController, type ReadonlyPropertyPanelProps } from '@/components/ReadonlyPropertyPanelController';
import { ReadonlyPropertyRows } from '@/components/ReadonlyPropertyRows';

export { ReadonlyRow } from '@/components/ReadonlyPropertyRows';

// Retain the synchronous upstream entry for direct consumers and SSR.
export function ReadonlyPropertyPanel(props: ReadonlyPropertyPanelProps) {
  return <ReadonlyPropertyPanelController {...props} Rows={ReadonlyPropertyRows} />;
}
