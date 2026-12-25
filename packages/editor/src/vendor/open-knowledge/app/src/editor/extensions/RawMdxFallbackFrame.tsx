import { useLingui } from '@lingui/react/macro';
import type { NodeViewProps } from '@tiptap/core';
import { NodeViewWrapper } from '@tiptap/react';
import type { ReactNode } from 'react';
import { classifySeverity, SEVERITY_STYLES } from '../utils/severity';

const UNREGISTERED_REASON_PREFIX = 'Unregistered component:';

function extractUnregisteredComponentName(reason: string): string | null {
  if (!reason.startsWith(UNREGISTERED_REASON_PREFIX)) return null;
  const name = reason.slice(UNREGISTERED_REASON_PREFIX.length).trim();
  return name.length > 0 ? name : null;
}

export function useRawMdxLabels(node: NodeViewProps['node']) {
  const { t } = useLingui();
  const reason = (node.attrs.reason as string) || t`Parse failed`;
  const contentLabel = t`Editing broken MDX source: ${reason}`;
  const severity = classifySeverity(reason);
  const style = SEVERITY_STYLES[severity];
  const unregisteredComponentName =
    severity === 'info' ? extractUnregisteredComponentName(reason) : null;

  return {
    reason, content: contentLabel, severity, style, unregisteredComponentName,
    badge: t(style.label), deleteLabel: t`Delete block`,
    unknownLabel: unregisteredComponentName ? t`Unknown component: ${unregisteredComponentName}` : undefined,
  };
}

type FrameProps = Pick<NodeViewProps, 'editor' | 'getPos'> & {
  labels: ReturnType<typeof useRawMdxLabels>;
  children: ReactNode;
  renderDelete(onDelete: () => void, label: string): ReactNode;
};
export function RawMdxFallbackFrame({ editor, getPos, labels, renderDelete, children }: FrameProps) {
  const { reason, style, severity, unregisteredComponentName } = labels;
  const handleDelete = () => {
    const p = typeof getPos === 'function' ? getPos() : undefined;
    if (typeof p !== 'number') return;
    editor.chain().focus().setNodeSelection(p).deleteSelection().run();
  };

  const wrapperClassName = unregisteredComponentName
    ? `raw-mdx-fallback-wrapper jsx-component-wrapper jsx-component-wrapper--unregistered relative my-2 py-2 rounded border border-dashed ${style.wrapperClass}`
    : `raw-mdx-fallback-wrapper relative my-2 py-2 rounded border border-dashed ${style.wrapperClass}`;
  const wildcardChromeProps = unregisteredComponentName
    ? {
        'data-jsx-component': '',
        role: 'group' as const,
        'aria-label': labels.unknownLabel,
      }
    : {};

  return (
    <NodeViewWrapper
      className={wrapperClassName}
      contentEditable={false}
      data-drag-handle=""
      draggable="true"
      data-severity={severity}
      {...wildcardChromeProps}
    >
      <div // oxlint-disable-line jsx-a11y/no-static-element-interactions -- stopPropagation required inside PM NodeView
        className="absolute top-1 right-1 z-10 flex items-center gap-1.5"
        contentEditable={false}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <span
          className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${style.badgeClass}`}
          title={reason}
        >
          {labels.badge}
        </span>
        {renderDelete(handleDelete, labels.deleteLabel)}
      </div>
      {children}
    </NodeViewWrapper>
  );
}
