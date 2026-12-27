// @vitest-environment jsdom
import { satisfierId, type HostSnapshot } from '@inkeep/open-knowledge-core/agent-registry';
import type { HandoffOutcome } from '@inkeep/open-knowledge-core/handoff';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { StrictMode } from 'react';
import ts from 'typescript';
import { afterEach, expect, test, vi } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import type { ApplyAgentConnectionsResult } from '@/lib/agent-connections';
import type { ConfigureConnectionDialog } from '../settings/AgentConnectionDialogs';
import {
  ExternalHandoffGateProvider,
  setSetupPromptDismissed,
  useExternalHandoffGate,
} from './ExternalHandoffGate';

type Dialog = typeof ConfigureConnectionDialog;
function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
}
const projectMcp = satisfierId({ agent: 'claude', piece: 'mcp', scope: 'project', kind: 'config-entry' });
const userMcp = satisfierId({ agent: 'claude', piece: 'mcp', scope: 'user', kind: 'config-entry' });
const projectSkill = satisfierId({ agent: 'claude', piece: 'skill', scope: 'project', kind: 'skill-bundle-copy' });
function snapshot(connected: boolean): HostSnapshot {
  return {
    probes: {
      env: 'desktop',
      satisfiers: {
        [projectMcp]: { state: connected ? 'satisfied' : 'absent' },
        [userMcp]: { state: 'absent' },
        [projectSkill]: { state: 'satisfied' },
      },
    },
    detection: { probed: true, detected: ['claude'] },
  };
}
function result(connected: boolean): ApplyAgentConnectionsResult {
  return { ok: true, report: { actions: [], conflicts: [], withheld: [] }, snapshot: snapshot(connected) };
}
function Probe({ open, connection, onOpenChange, alternateAction }: Parameters<Dialog>[0]) {
  return open ? (
    <section role="dialog" aria-label={connection?.label}>
      <button onClick={() => onOpenChange(false)}>Close setup</button>
      <button onClick={alternateAction?.onClick}>Open without setup</button>
    </section>
  ) : null;
}
let id = 0;
function fixture({
  connected = false,
  installed = true,
  skipped = false,
  load,
  apply = vi.fn(async () => result(connected)),
}: {
  connected?: boolean;
  installed?: boolean;
  skipped?: boolean;
  load: () => Promise<Dialog>;
  apply?: NonNullable<Parameters<typeof ExternalHandoffGateProvider>[0]['applyConnections']>;
}) {
  const projectDir = '/synthetic-handoff-' + ++id;
  if (skipped) setSetupPromptDismissed('claude-code', projectDir, true);
  const outcomes: Promise<HandoffOutcome>[] = [];
  const raw = vi.fn(async (): Promise<HandoffOutcome> => ({ ok: true }));
  function Driver() {
    const gate = useExternalHandoffGate();
    return (
      <>
        <button
          onClick={() => {
            outcomes.push(
              gate.dispatch('claude-code', raw, {
                projectDir,
                installState: { installed },
              }),
            );
          }}
        >
          Open agent
        </button>
        <button>Elsewhere</button>
      </>
    );
  }
  const component = render(
    <StrictMode>
      <TooltipProvider>
        <ExternalHandoffGateProvider applyConnections={apply} loadConfigureDialog={load}>
          <Driver />
        </ExternalHandoffGateProvider>
      </TooltipProvider>
    </StrictMode>,
  );
  const trigger = screen.getByRole('button', { name: 'Open agent' });
  function start() {
    trigger.focus();
    fireEvent.click(trigger);
  }
  return { component, trigger, start, outcomes, raw, apply };
}
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
});

test('the real explorer gate cannot pull the Configure dialog UI through a value import', () => {
  const actual = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'ExternalHandoffGate.tsx'), 'utf8');
  const ast = ts.createSourceFile('ExternalHandoffGate.tsx', actual, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const spec = '@/components/settings/AgentConnectionDialogs';
  const eager = ast.statements.filter(
    (node) =>
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      node.moduleSpecifier.text === spec &&
      node.importClause?.isTypeOnly !== true,
  );
  expect(eager).toEqual([]);
  let dynamic = 0;
  function visit(node: ts.Node) {
    if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteral(node.arguments[0]!) &&
      node.arguments[0]!.text === spec
    )
      dynamic++;
    ts.forEachChild(node, visit);
  }
  visit(ast);
  expect(dynamic).toBe(1);
});

test('dormant, connected, uninstalled and remembered-skip handoff never demand the setup dialog', async () => {
  for (const options of [{ connected: true }, { installed: false }, { skipped: true }]) {
    const load = vi.fn(async () => Probe);
    const f = fixture({ ...options, load });
    expect(load).not.toHaveBeenCalled();
    f.start();
    await act(async () => {
      expect(await f.outcomes[0]).toEqual(options.installed === false ? { ok: false, reason: 'not-installed' } : { ok: true });
    });
    expect(load).not.toHaveBeenCalled();
    expect(f.raw).toHaveBeenCalledTimes(options.installed === false ? 0 : 1);
    f.component.unmount();
  }
});

test('an actual not-connected readiness waits on the one explicit owner before mounting the original Configure dialog', async () => {
  const gate = deferred<Dialog>();
  const load = vi.fn(() => gate.promise);
  const f = fixture({ load });
  f.start();
  await waitFor(() => expect(load).toHaveBeenCalledTimes(1));
  expect(screen.getByRole('status').textContent).toContain('Checking connection');
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(f.raw).not.toHaveBeenCalled();
  const { ConfigureConnectionDialog: Original } = await import('../settings/AgentConnectionDialogs');
  await act(async () => gate.resolve(Original));
  const dialog = await screen.findByRole('dialog');
  expect(dialog.textContent).toContain('Choose what OpenKnowledge sets up');
  expect(f.raw).not.toHaveBeenCalled();
  fireEvent.click(within(dialog).getByRole('button', { name: /^Open /u }));
  await act(async () => expect(await f.outcomes[0]).toEqual({ ok: true }));
  expect(f.raw).toHaveBeenCalledOnce();
  expect(load).toHaveBeenCalledOnce();
});

test('loading can be canceled; composing Escape does not cancel, and a late module cannot open or dispatch', async () => {
  const gate = deferred<Dialog>();
  const f = fixture({ load: () => gate.promise });
  f.start();
  await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
  fireEvent.keyDown(document, { key: 'Escape', isComposing: true });
  expect(screen.getByRole('status')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  await act(async () => expect(await f.outcomes[0]).toEqual({ ok: false, reason: 'setup-canceled' }));
  expect(document.activeElement).toBe(f.trigger);
  await act(async () => gate.resolve(Probe));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(f.raw).not.toHaveBeenCalled();
});

test('failed chunk does not bypass setup; explicit retry keeps the original readiness and only then offers dispatch', async () => {
  const first = deferred<Dialog>(), second = deferred<Dialog>();
  const load = vi.fn().mockImplementationOnce(() => first.promise).mockImplementationOnce(() => second.promise);
  const f = fixture({ load });
  f.start();
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  await act(async () => first.reject(new Error('synthetic resource failure')));
  expect(screen.getByRole('alert').textContent).toContain('Something went wrong');
  expect(f.raw).not.toHaveBeenCalled();
  expect(f.apply).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  await act(async () => second.resolve(Probe));
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(f.apply).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Open without setup' }));
  await act(async () => expect(await f.outcomes[0]).toEqual({ ok: true }));
  expect(f.raw).toHaveBeenCalledOnce();
});

test('superseding an in-flight setup and unmount retire prior promises without opening a late dialog', async () => {
  const gate = deferred<Dialog>();
  const load = vi.fn(() => gate.promise);
  const f = fixture({ load });
  f.start();
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  f.start();
  await act(async () => expect(await f.outcomes[0]).toEqual({ ok: false, reason: 'superseded' }));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  f.component.unmount();
  await act(async () => expect(await f.outcomes[1]).toEqual({ ok: false, reason: 'superseded' }));
  await act(async () => gate.resolve(Probe));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(f.raw).not.toHaveBeenCalled();
});

test('focus leaving a pending setup retires it without stealing the new focus', async () => {
  const gate = deferred<Dialog>();
  const f = fixture({ load: () => gate.promise });
  f.start();
  await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
  const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
  act(() => elsewhere.focus());
  await act(async () => expect(await f.outcomes[0]).toEqual({ ok: false, reason: 'setup-canceled' }));
  await act(async () => gate.resolve(Probe));
  expect(document.activeElement).toBe(elsewhere);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(f.raw).not.toHaveBeenCalled();
});

test('saving the real setup preserves the original connection-intent/readiness boundary and dispatches at most once', async () => {
  const gate = deferred<Dialog>();
  const apply = vi.fn().mockResolvedValueOnce(result(false)).mockResolvedValueOnce(result(true));
  const f = fixture({ load: () => gate.promise, apply });
  f.start();
  await waitFor(() => expect(screen.getByRole('status')).toBeTruthy());
  const { ConfigureConnectionDialog: Original } = await import('../settings/AgentConnectionDialogs');
  await act(async () => gate.resolve(Original));
  const dialog = await screen.findByRole('dialog');
  fireEvent.click(within(dialog).getByRole('checkbox', { name: /Project MCP server/u }));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
  await act(async () => expect(await f.outcomes[0]).toEqual({ ok: true }));
  expect(apply).toHaveBeenCalledTimes(2);
  expect(apply.mock.calls[0]?.[0]).toEqual([]);
  expect(apply.mock.calls[1]?.[0]).toEqual(expect.arrayContaining([expect.objectContaining({ satisfierId: projectMcp, desired: 'present' })]));
  expect(f.raw).toHaveBeenCalledOnce();
});
