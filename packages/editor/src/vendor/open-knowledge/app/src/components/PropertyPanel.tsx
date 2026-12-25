import { PropertyPanelController, type PropertyPanelProps } from '@/components/PropertyPanelController';
import { PropertyPanelRows } from '@/components/PropertyPanelRows';

// Keep the upstream synchronous entry. Hosted editors use the demand adapter.
export function PropertyPanel(props: PropertyPanelProps) {
  return <PropertyPanelController {...props} Rows={PropertyPanelRows} />;
}
