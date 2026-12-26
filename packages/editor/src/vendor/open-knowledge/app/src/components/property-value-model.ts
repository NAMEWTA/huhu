import type { FrontmatterType, FrontmatterValue } from '@inkeep/open-knowledge-core/frontmatter/schema';
import { localIsoDate } from '@inkeep/open-knowledge-core/utils/local-iso-date';

export const DEFAULT_VALUE_FOR_TYPE: Record<FrontmatterType, FrontmatterValue> = {
  text: '',
  number: 0,
  boolean: false,
  date: '',
  list: [],
  object: {},
};

export function defaultValueForType(type: FrontmatterType): FrontmatterValue {
  return type === 'date' ? localIsoDate() : DEFAULT_VALUE_FOR_TYPE[type];
}

export function coerceValue(value: FrontmatterValue, target: FrontmatterType): FrontmatterValue {
  switch (target) {
    case 'text': {
      if (Array.isArray(value)) return value.join(', ');
      if (typeof value === 'object' && value !== null) return '';
      return String(value);
    }
    case 'number': {
      if (typeof value === 'number') return value;
      if (typeof value === 'object' && value !== null) return 0;
      const head = Array.isArray(value) ? value[0] : value;
      const candidate = typeof head === 'string' ? head : head == null ? '' : String(head);
      const parsed = Number.parseFloat(candidate);
      return Number.isFinite(parsed) ? parsed : 0;
    }
    case 'boolean': {
      if (typeof value === 'boolean') return value;
      if (typeof value === 'number') return value !== 0;
      if (typeof value === 'object' && value !== null) return false;
      const head = Array.isArray(value) ? value[0] : value;
      const candidate = typeof head === 'string' ? head : head == null ? '' : String(head);
      return candidate.toLowerCase() === 'true';
    }
    case 'date': {
      if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
      return localIsoDate();
    }
    case 'list': {
      if (Array.isArray(value)) return value;
      if (typeof value === 'object' && value !== null) return [];
      const s = String(value);
      return s ? [s] : [];
    }
    case 'object': {
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value;
      return {};
    }
  }
}
