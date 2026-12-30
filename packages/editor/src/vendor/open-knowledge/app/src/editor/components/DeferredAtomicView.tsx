import { Button } from '@huhu/ui/controls';
import { Trans } from '@lingui/react/macro';
import { type ComponentType, useEffect, useSyncExternalStore } from 'react';
import { createViewOwner } from '../../../../../../rich/view-owner';

// Use only for leaves without editable children. The node wrapper, document and
// commands stay mounted. A transfer failure must not become a render error,
// which would cause JsxComponentView to rewrite the block as raw MDX.
export function createAtomicView<Module>(load: () => Promise<Module>) {
  const owner = createViewOwner(load);
  return function bind<Props extends object>(
    select: (module: Module) => ComponentType<Props>,
    { secondary = false } = {},
  ) {
    return function AtomicView(props: Props) {
      const state = useSyncExternalStore(owner.subscribe, owner.get, owner.get);
      useEffect(owner.begin, []);
      if (state.state === 'ready') {
        const View = select(state.view);
        return <View {...props} />;
      }
      // A diagram and its lightbox have a single visible retry action.
      if (secondary) return null;
      const failed = state.state === 'failed';
      return (
        <span data-clipboard-atomic-source="true">
          <span contentEditable={false} data-clipboard-omit="true" role="status" aria-busy={!failed}>
            {failed ? (
              <>
                <Trans>Failed to load file</Trans>{' '}
                <Button
                  type="button"
                  controlSize="compact"
                  onMouseDown={(event) => event.stopPropagation()}
                  onKeyDown={(event) => event.stopPropagation()}
                  onClick={(event) => {
                    event.stopPropagation();
                    void owner.request().catch(() => undefined);
                  }}
                >
                  <Trans>Retry</Trans>
                </Button>
              </>
            ) : (
              <Trans>Loading...</Trans>
            )}
          </span>
        </span>
      );
    };
  };
}
