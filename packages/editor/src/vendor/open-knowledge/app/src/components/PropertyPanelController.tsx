import type { DragEndEvent } from '@dnd-kit/core';
import type { HocuspocusProvider } from '@hocuspocus/provider';
import type { FrontmatterBinding, FrontmatterSnapshot } from '@inkeep/open-knowledge-core/bridge';
import { fieldErrorsFromError } from '@inkeep/open-knowledge-core/frontmatter/errors';
import {
  type FrontmatterPatch,
  type FrontmatterType,
  type FrontmatterValue,
  frontmatterValuesEqual,
  inferType,
  isFrontmatterValueEmpty,
} from '@inkeep/open-knowledge-core/frontmatter/schema';
import { Trans, useLingui } from '@lingui/react/macro';
import { AlertTriangle, Plus } from 'lucide-react';
import { type ComponentType, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CommentedDocProvider } from '@/comments/CommentedDocContext';
import { usePropertyAnchorClick } from '@/comments/property-anchor-click';
import type { AddPropertyFieldSuggestion } from '@/components/AddPropertyNameField';
import { FrontmatterBindingProvider } from '@/components/FrontmatterBindingContext';
import type { AddDraft, RenameDraft } from '@/components/FrontmatterRow';
import type { PropertyKeys, PropertyRowsProps } from '@/components/property-rows-contract';
import { PropertyAddFooter } from '@/components/PropertyAddFooter';
import { useProperties } from '@/components/PropertyContext';
import { PropertyDisclosure } from '@/components/PropertyDisclosure';
import {
  coerceValue,
  DEFAULT_VALUE_FOR_TYPE,
  defaultValueForType,
} from '@/components/property-value-model';
import { usePropertiesCollapsed } from '@/components/properties-collapsed-store';
import { Button } from '@/components/ui/button';
import { useDocLintConfig } from '@/editor/lint-config-client';
import { withPreviewTabPromotion } from '@/editor/preview-tab-intent';
import {
  partitionFrontmatterProblems,
  useFrontmatterDiagnostics,
} from '@/editor/useFrontmatterDiagnostics';
import { usePublishFrontmatterSelection } from '@/hooks/use-selection-context';
import type { FieldEnumConstraint } from '@/lib/frontmatter-enum-constraints';
import type { SchemaField } from '@/lib/frontmatter-schema-fields';

interface StagedDraft extends AddDraft {
  id: string;
  focusField: 'name' | 'value';
}

export interface PropertyPanelProps {
  provider: HocuspocusProvider;
  reservedKeys?: readonly string[];
  readOnlyKeys?: PropertyKeys;
  readOnlyHint?: string;
  heading?: ReactNode;
  addLabel?: string;
  identitySlot?: ReactNode;
}

interface ControllerProps extends PropertyPanelProps {
  Rows: ComponentType<PropertyRowsProps>;
  bridge: typeof import('./property-document') | null;
  requestDocument?: () => void;
  pendingDocument?: ReactNode;
}

// Mount the listener with the actual disclosure. The empty action and the
// pending document have no property container to receive delegated clicks.
function PropertyAnchor({ panelRef, docName }: Pick<PropertyRowsProps, 'panelRef'> & { docName: string }) {
  usePropertyAnchorClick(panelRef, docName);
  return null;
}

function readInitialSnapshot(provider: PropertyPanelProps['provider'], bridge: ControllerProps['bridge']): FrontmatterSnapshot {
  if (!bridge) return { map: {}, keys: [], parseError: undefined };
  const ytext = provider.document.getText('source').toString();
  const { map, parseError } = bridge.readFmRegionWithError(ytext);
  const keys = bridge.readFmKeys(ytext);
  return { map, keys, parseError };
}

export function PropertyPanelController({
  provider, reservedKeys, readOnlyKeys, readOnlyHint, heading, addLabel, identitySlot, Rows,
  bridge, requestDocument, pendingDocument,
}: ControllerProps) {
  const { t } = useLingui();
  const reserved = new Set(reservedKeys ?? []);
  const readOnly = useMemo(() => {
    if (typeof readOnlyKeys !== 'function') return new Set(readOnlyKeys);
    return new Set(bridge ? readOnlyKeys(bridge.readFmRegionWithError) : []);
  }, [readOnlyKeys, bridge]);
  const [binding, setBinding] = useState<FrontmatterBinding | null>(null);
  const [snapshot, setSnapshot] = useState<FrontmatterSnapshot>(() =>
    readInitialSnapshot(provider, bridge),
  );

  useLayoutEffect(() => {
    if (!bridge) return;
    const next = withPreviewTabPromotion(
      bridge.bindFrontmatterDoc(provider),
      provider.configuration.name ?? '',
    );
    setBinding(next);
    setSnapshot(next.current());
    const unsub = next.subscribe((s) => {
      setSnapshot(s);
    });
    return () => {
      unsub();
      next.dispose();
      setBinding((prev) => (prev === next ? null : prev));
    };
  }, [provider, bridge]);

  const map = snapshot.map;
  const orderedKeys = snapshot.keys;
  const parseError = snapshot.parseError;

  const [collapsed, setCollapsed] = usePropertiesCollapsed();
  const [overrides, setOverrides] = useState<Record<string, FrontmatterType>>({});
  const [adding, setAdding] = useState<StagedDraft[]>([]);
  const [focusRowId, setFocusRowId] = useState<string | null>(null);
  const blankDraftSeq = useRef(0);
  const focusOrigin = useRef<Element | null>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const returnAddFocus = useRef<{ document: Document; origin: Element | null } | null>(null);
  useLayoutEffect(() => {
    const pending = returnAddFocus.current;
    if (!pending || adding.length !== 0) return;
    // An external fence can replace Add with a loader. Wait for the binding's
    // first snapshot, since that may also replace the empty panel's button.
    if (pendingDocument || (bridge && !binding)) {
      const revoke = () => { returnAddFocus.current = null; };
      pending.document.addEventListener('focusin', revoke, true);
      pending.document.addEventListener('pointerdown', revoke, true);
      return () => {
        pending.document.removeEventListener('focusin', revoke, true);
        pending.document.removeEventListener('pointerdown', revoke, true);
      };
    }
    returnAddFocus.current = null;
    const active = pending.document.activeElement;
    if (active === pending.document.body || active === pending.origin) addButtonRef.current?.focus();
  }, [adding.length, pendingDocument, bridge, binding]);
  const [renaming, setRenaming] = useState<RenameDraft | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [resetCounters, setResetCounters] = useState<Record<string, number>>({});
  const docName = provider.configuration.name ?? '';

  const lint = useDocLintConfig(docName === '' ? null : docName);
  const fields = lint.properties?.();
  const enumConstraints = fields?.enumConstraints ?? new Map<string, FieldEnumConstraint>();
  const { invalid: invalidProperties, missing: missingProperties } = partitionFrontmatterProblems(
    useFrontmatterDiagnostics(provider, fields?.frontmatterConfig ?? null),
  );
  const schemaFields = fields?.schemaFields ?? new Map<string, SchemaField>();

  const panelRef = useRef<HTMLDivElement>(null);
  usePublishFrontmatterSelection(panelRef, docName);

  function commitPatch(patch: FrontmatterPatch): PatchResult {
    if (!binding) {
      return { ok: false, error: t`Connecting` };
    }
    if (Object.keys(patch).some((key) => readOnly.has(key))) {
      return { ok: false, error: readOnlyHint ?? t`This property is read-only` };
    }
    const result = binding.patch(patch);
    if (result.ok) return { ok: true };
    if (result.error.code === 'WRITE_ERROR') {
      console.warn('[PropertyPanel] binding write error:', result.error.detail);
      return { ok: false, error: result.error.detail };
    }
    const fieldErrors = fieldErrorsFromError(result.error);
    const firstIssue = result.error.issues[0]?.message ?? t`Invalid patch payload`;
    return {
      ok: false,
      error: firstIssue,
      fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
    };
  }

  function clearError(key: string) {
    setErrors((prev) => {
      if (!Object.hasOwn(prev, key)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  function setErrorForKeys(result: PatchResult, keys: readonly string[]) {
    if (result.ok) return;
    const generic = result.error ?? t`Failed to update property`;
    const fieldErrors = result.fieldErrors ?? {};
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of keys) {
        next[key] = fieldErrors[key] ?? generic;
      }
      return next;
    });
    setResetCounters((prev) => {
      const next = { ...prev };
      for (const key of keys) {
        next[key] = (next[key] ?? 0) + 1;
      }
      return next;
    });
  }

  function commitProperty(key: string, value: FrontmatterValue) {
    clearError(key);
    const result = commitPatch({ [key]: value });
    setErrorForKeys(result, [key]);
  }

  function removeProperty(key: string) {
    clearError(key);
    const result = commitPatch({ [key]: null });
    setErrorForKeys(result, [key]);
  }

  function renameProperty(oldKey: string, newKey: string): PatchResult {
    if (!binding) return { ok: false, error: t`Connecting` };
    if (oldKey === newKey) return { ok: true };
    if (readOnly.has(oldKey) || readOnly.has(newKey)) return { ok: false, error: readOnlyHint ?? t`This property is read-only` };
    const result = binding.rename(oldKey, newKey);
    if (result.ok) return { ok: true };
    if (result.error.code === 'WRITE_ERROR') {
      return { ok: false, error: result.error.detail };
    }
    const fieldErrors = fieldErrorsFromError(result.error);
    const firstIssue = result.error.issues[0]?.message ?? t`Failed to rename`;
    return {
      ok: false,
      error: firstIssue,
      fieldErrors: Object.keys(fieldErrors).length > 0 ? fieldErrors : undefined,
    };
  }

  function rowId(key: string, idx: number): string {
    return `${key} ${idx}`;
  }

  function handleDragEnd(event: DragEndEvent): void {
    if (!binding) return;
    const activeId = String(event.active.id);
    const overId = event.over ? String(event.over.id) : null;
    if (!overId || activeId === overId) return;

    const ids = orderedKeys.map((k, i) => rowId(k, i));
    const oldIndex = ids.indexOf(activeId);
    const newIndex = ids.indexOf(overId);
    if (oldIndex < 0 || newIndex < 0 || readOnly.has(orderedKeys[oldIndex] ?? "")) return;

    const next = orderedKeys.slice();
    const [moved] = next.splice(oldIndex, 1);
    if (!moved) return;
    next.splice(newIndex, 0, moved);

    const result = binding.reorder(next);
    if (!result.ok) {
      console.warn('[PropertyPanel] reorder failed:', result.error);
    }
  }

  function setType(key: string, nextType: FrontmatterType) {
    const current = map[key];
    if (current === undefined) return;
    setOverrides((prev) => ({ ...prev, [key]: nextType }));
    const coerced = coerceValue(current, nextType);
    if (!Object.hasOwn(map, key) || !frontmatterValuesEqual(current, coerced)) {
      commitProperty(key, coerced);
    }
  }

  function blankDraft(): StagedDraft {
    blankDraftSeq.current += 1;
    return {
      id: `blank-${blankDraftSeq.current}`,
      name: '',
      type: 'text',
      value: '',
      error: null,
      focusField: 'name',
    };
  }

  function stageMissingDrafts(): StagedDraft[] {
    const staged: StagedDraft[] = [];
    for (const diagnostic of missingProperties) {
      const name = diagnostic.frontmatterProperty;
      if (name === undefined || name === '') continue;
      if (Object.hasOwn(map, name)) continue;
      if (reserved.has(name) || readOnly.has(name)) continue;
      const id = `staged-${name}`;
      const existing = adding.find((draft) => draft.id === id);
      if (existing) {
        staged.push(existing);
        continue;
      }
      const type = schemaFields.get(name)?.type ?? 'text';
      staged.push({
        id,
        name,
        type,
        value: DEFAULT_VALUE_FOR_TYPE[type],
        error: null,
        focusField: 'value',
      });
    }
    return staged;
  }

  function openDrafts(drafts: StagedDraft[]) {
    requestDocument?.();
    focusOrigin.current = panelRef.current?.ownerDocument.activeElement ??
      (typeof document === 'undefined' ? null : document.activeElement);
    setAdding(drafts);
    setFocusRowId(drafts[0]?.id ?? null);
    setCollapsed(false);
  }

  function beginAddBlank() {
    openDrafts([blankDraft()]);
  }

  function beginAddMissing() {
    const staged = stageMissingDrafts();
    openDrafts(staged.length > 0 ? staged : [blankDraft()]);
  }

  const { addPropertySignal, clearAddProperty } = useProperties();
  const addSignal = addPropertySignal.get(docName) ?? 0;
  // biome-ignore lint/correctness/useExhaustiveDependencies: `beginAddMissing` closes over live render state (the snapshot map, the diagnostics) and is a new function every render — depending on it would re-stage the rows continuously, discarding whatever the user had typed. The counter is the signal; the effect must fire on it alone.
  useEffect(() => {
    if (addSignal > 0) beginAddMissing();
  }, [addSignal]);
  useEffect(() => {
    return () => clearAddProperty(docName);
  }, [docName, clearAddProperty]);

  function updateDraft(id: string, patch: (draft: StagedDraft) => StagedDraft) {
    setAdding((prev) => prev.map((draft) => (draft.id === id ? patch(draft) : draft)));
  }

  function changeAddType(id: string, nextType: FrontmatterType) {
    updateDraft(id, (draft) => ({
      ...draft,
      type: nextType,
      value: defaultValueForType(nextType),
      error: null,
    }));
  }

  function changeAddValue(id: string, value: FrontmatterValue) {
    updateDraft(id, (draft) => ({ ...draft, value }));
  }

  function changeAddName(id: string, name: string) {
    updateDraft(id, (draft) => ({ ...draft, name, error: null }));
  }

  function pickAddField(id: string, suggestion: AddPropertyFieldSuggestion) {
    updateDraft(id, (draft) => ({
      ...draft,
      name: suggestion.name,
      type: suggestion.type,
      value: defaultValueForType(suggestion.type),
      error: null,
    }));
  }

  function commitAdd(id: string, valueOverride?: FrontmatterValue) {
    const draft = adding.find((entry) => entry.id === id);
    if (!draft) return;
    const value = valueOverride ?? draft.value;
    const fail = (error: string) => updateDraft(id, (prev) => ({ ...prev, value, error }));
    const trimmed = draft.name.trim();
    if (!trimmed) {
      fail(t`Name is required`);
      return;
    }
    if (isFrontmatterValueEmpty(value)) {
      fail(t`Value is required`);
      return;
    }
    if (trimmed === 'frontmatter') {
      fail(t`"frontmatter" is a reserved property name`);
      return;
    }
    if (Object.hasOwn(map, trimmed)) {
      fail(t`Property "${trimmed}" already exists`);
      return;
    }
    const result = commitPatch({ [trimmed]: value });
    if (result.ok) {
      setAdding((prev) => prev.filter((entry) => entry.id !== id));
      return;
    }
    fail(result.fieldErrors?.[trimmed] ?? result.error ?? t`Failed to add property`);
  }

  function cancelAdd(id: string) {
    setAdding((prev) => prev.filter((entry) => entry.id !== id));
  }

  function beginRename(key: string) {
    setRenaming({ key, draft: key, error: null });
  }

  function changeRenameDraft(draft: string) {
    setRenaming((prev) => (prev ? { ...prev, draft, error: null } : prev));
  }

  function cancelRename() {
    setRenaming(null);
  }

  function commitRename() {
    if (!renaming) return;
    const trimmed = renaming.draft.trim();
    if (!trimmed) {
      setRenaming(null);
      return;
    }
    if (trimmed === renaming.key) {
      setRenaming(null);
      return;
    }
    if (trimmed === 'frontmatter') {
      setRenaming({ ...renaming, error: t`"frontmatter" is a reserved property name` });
      return;
    }
    if (Object.hasOwn(map, trimmed)) {
      setRenaming({ ...renaming, error: t`Property "${trimmed}" already exists` });
      return;
    }
    const result = renameProperty(renaming.key, trimmed);
    if (result.ok) {
      setOverrides((prev) => {
        if (!Object.hasOwn(prev, renaming.key)) return prev;
        const next = { ...prev };
        next[trimmed] = next[renaming.key];
        delete next[renaming.key];
        return next;
      });
      clearError(renaming.key);
      setRenaming(null);
      return;
    }
    const fieldError = result.fieldErrors?.[trimmed] ?? result.fieldErrors?.[renaming.key];
    const message = fieldError ?? result.error ?? t`Failed to rename property`;
    setRenaming({ ...renaming, error: message });
  }

  const renderKeys = (orderedKeys.length > 0 ? orderedKeys : Object.keys(map)).filter(
    (k) => !reserved.has(k),
  );

  const dupCount = new Map<string, number>();
  for (const k of renderKeys) dupCount.set(k, (dupCount.get(k) ?? 0) + 1);

  const empty =
    renderKeys.length === 0 &&
    adding.length === 0 &&
    !parseError &&
    !identitySlot &&
    invalidProperties.length === 0;
  if (pendingDocument && adding.length === 0) return pendingDocument;
  if (empty && !heading) return null;

  const offerableFields: AddPropertyFieldSuggestion[] = [...schemaFields]
    .filter(([name]) => !Object.hasOwn(map, name) && !reserved.has(name) && !readOnly.has(name))
    .map(([name, field]) => ({ name, ...field }));

  function suggestionsFor(rowId: string): AddPropertyFieldSuggestion[] {
    const claimed = new Set(
      adding
        .filter((draft) => draft.id !== rowId)
        .map((draft) => draft.name.trim())
        .filter((name) => name !== ''),
    );
    return claimed.size === 0
      ? offerableFields
      : offerableFields.filter((field) => !claimed.has(field.name));
  }

  const PROP_CONTENT_SHIFT = '[--prop-drag-gutter:1.375rem] -ml-(--prop-drag-gutter)';
  const PROP_GUTTER_COMPENSATE = 'ml-(--prop-drag-gutter)';

  const addButton = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      ref={addButtonRef}
      data-testid="add-property-trigger"
      onClick={beginAddBlank}
      aria-label={addLabel ?? t`Add property`}
      className="flex items-center gap-1.5 rounded px-2 py-1 font-medium text-sm hover:bg-muted/50 hover:text-foreground"
    >
      <Plus className="size-3.5" aria-hidden />
      {addLabel ?? <Trans>Add property</Trans>}
    </Button>
  );
  if (empty) {
    return <div className="editor-content-aligned p-1" data-testid="property-panel">{addButton}</div>;
  }
  const rows: PropertyRowsProps['rows'] = renderKeys.flatMap<PropertyRowsProps['rows'][number]>((key, idx) => {
    const value = map[key];
    if (value === undefined) return [];
    const id = `${key}-${idx}`;
    if (readOnly.has(key)) return [{ id, readonly: true as const, props: { keyName: key, value, hint: readOnlyHint } }];
    return [{
      id,
      readonly: false as const,
      props: {
        sortableId: rowId(key, idx),
        keyName: key,
        value,
        declared: overrides[key] ?? inferType(value),
        enumConstraint: enumConstraints.get(key),
        error: errors[key] ?? null,
        resetCounter: resetCounters[key] ?? 0,
        isDuplicate: (dupCount.get(key) ?? 0) > 1,
        rename: {
          state: renaming?.key === key ? renaming : null,
          onBegin: () => beginRename(key),
          onChangeDraft: changeRenameDraft,
          onCommit: commitRename,
          onCancel: cancelRename,
        },
        onCommit: (v: FrontmatterValue) => commitProperty(key, v),
        onChangeType: (type: FrontmatterType) => setType(key, type),
        onRemove: () => removeProperty(key),
      },
    }];
  });
  const draftRows: PropertyRowsProps['drafts'] = adding.map<PropertyRowsProps['drafts'][number]>((draft) => ({
    id: draft.id,
    props: {
      rowId: draft.id,
      draft,
      autoFocus: draft.id === focusRowId ? draft.focusField : 'none',
      enumConstraint: enumConstraints.get(draft.name.trim()),
      fieldSuggestions: suggestionsFor(draft.id),
      onChangeName: (name) => changeAddName(draft.id, name),
      onChangeType: (type) => changeAddType(draft.id, type),
      onChangeValue: (value) => changeAddValue(draft.id, value),
      onPickField: (suggestion) => pickAddField(draft.id, suggestion),
      onCommit: (valueOverride) => commitAdd(draft.id, valueOverride),
      onCancel: () => cancelAdd(draft.id),
    },
  }));
  return (
    <FrontmatterBindingProvider binding={binding}>
      <CommentedDocProvider docName={docName === '' ? null : docName}>
        <PropertyDisclosure
          ref={panelRef}
          title={heading ?? <Trans>Properties</Trans>}
          count={renderKeys.length}
          problemCount={invalidProperties.length}
          problemMessages={invalidProperties.map((d) => d.message)}
          testId="property-panel"
          className="pt-4"
          contentClassName={PROP_CONTENT_SHIFT}
          open={!collapsed}
          onOpenChange={(open) => setCollapsed(!open)}
        >
          <PropertyAnchor panelRef={panelRef} docName={docName} />
          {parseError ? (
            <div
              role="alert"
              data-testid="property-panel-yaml-error"
              className={`mb-1 ${PROP_GUTTER_COMPENSATE} flex items-start gap-1.5 rounded border border-destructive/30 bg-destructive/5 px-2 py-1.5 text-[11px] text-destructive`}
            >
              <AlertTriangle className="size-3.5 shrink-0 mt-0.5" />
              <div>
                <Trans>
                  The properties block at the top of this doc has a formatting error. Switch to
                  source mode to fix it.
                </Trans>
                <span className="block text-[10px] opacity-80">{parseError}</span>
              </div>
            </div>
          ) : null}
          {identitySlot}
          <Rows
            panelRef={panelRef}
            focusRowId={focusRowId}
            focusOrigin={focusOrigin.current}
            sortableIds={renderKeys.map((k, i) => rowId(k, i))}
            onDragEnd={handleDragEnd}
            rows={rows}
            drafts={draftRows}
            cancelPendingDrafts={(origin) => {
              if (origin) returnAddFocus.current = { document: origin.ownerDocument, origin };
              setAdding([]);
              setFocusRowId(null);
            }}
          />
          {draftRows.length === 0 ? <PropertyAddFooter>{addButton}</PropertyAddFooter> : null}
        </PropertyDisclosure>
      </CommentedDocProvider>
    </FrontmatterBindingProvider>
  );
}

interface PatchResult {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}
