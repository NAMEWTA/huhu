import { Transaction as CMTransaction } from '@codemirror/state';
import type { ViewUpdate } from '@codemirror/view';

export {
  subscribePreviewTabPromotion,
  requestPreviewTabPromotionForTab,
  requestPreviewTabPromotion,
  READ_ONLY_BINDING_METHODS,
  MUTATING_BINDING_METHODS,
  withPreviewTabPromotion,
  isUserIntentPmTransaction,
} from './preview-tab-intent';

export function isUserIntentCmUpdate(update: ViewUpdate): boolean {
  if (!update.docChanged) return false;
  return update.transactions.some(
    (transaction) => transaction.annotation(CMTransaction.userEvent) !== undefined,
  );
}
