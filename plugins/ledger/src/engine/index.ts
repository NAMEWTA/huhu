import { errors } from "@huhu/contracts";
import { bindCapability, canonicalJson, type CapabilityContext, type Dispatcher, type PluginEntry } from "@huhu/kernel";
import type { OpStep } from "@huhu/vault";
import type { z } from "zod";
import { AccountsView } from "../shared/entries.js";
import {
  account,
  accountsView,
  addBase,
  createAccount,
  previewBalance,
  requireActiveBook,
  saveDictionary,
  updateAccount,
} from "./accounts.js";
import { readAttachment, uploadAttachment } from "./attachments.js";
import {
  applyBatch,
  duplicateRecord,
  findRecord,
  previewBatch,
  recordsPage,
  saveRecord,
  viewRecord,
} from "./records.js";
import { LedgerStore, type BookState } from "./store.js";
import { LedgerImports } from "./imports.js";
import { exportCsv } from "./csv-export.js";
import { duplicateCandidates, offsetCandidates } from "./reconciliation-matches.js";
import { addOffset, groupView, merge, previewMerge, previewOffset, undoOffset } from "./reconciliation.js";
import { ReportView } from "../shared/reports.js";
import { report } from "./reports.js";
import { aggregate } from "./derived-index.js";
import { LedgerRecurring } from "./recurring.js";
import { budgetDetail, budgetOverview, copyBudgets, removeBudget, saveBudgets } from "./budgets.js";
import { loanSchedule } from "../shared/loan-schedule.js";
import { confirmLoan, loanList, previewLoan, removeLoan, saveLoan } from "./loans.js";
import { LedgerBackups } from "./backup/index.js";
import { draftReview, LedgerReferences, referencesFor, removeReference, saveReference } from "./references.js";
import { OverviewActivity } from "../shared/overview.js";
import { bookDescriptors } from "./book-descriptors.js";
import { entryDescriptors } from "./entry-descriptors.js";

export { ledgerPackageSelection, ledgerScopeSelection, validateLedgerPackage } from "./backup/snapshot.js";
export { withLedgerSnapshot } from "./store.js";
export { exportScopeLedgerBackup } from "./backup/index.js";

const descriptors = { ...bookDescriptors, ...entryDescriptors };
export const ledgerCapabilityDescriptors = Object.values(descriptors);

export type LedgerScopeRestoreGuard = (
  context: CapabilityContext,
  previewId: string,
  decision: "confirmed" | "abandon",
  assertOwnerCurrent: () => void,
) => Promise<"confirmed" | "cancelled" | null>;

export function apply(
  ctx: Parameters<PluginEntry["apply"]>[0],
  api: Parameters<PluginEntry["apply"]>[1],
  dispatcher: () => Pick<Dispatcher, "call">,
  zone: () => string,
  registerScopeRestore?: (guard: LedgerScopeRestoreGuard) => void | (() => void),
) {
  const store = new LedgerStore(api.vault.files, api.events, zone);
  const imports = new LedgerImports(store);
  const references = new LedgerReferences(dispatcher);
  const lifetime = new AbortController();
  const recurring = new LedgerRecurring(store, api, lifetime.signal);
  const backups = new LedgerBackups(store, (state) => recurring.backupRules(state));
  if (registerScopeRestore) {
    const settle: LedgerScopeRestoreGuard = (context, previewId, decision, assertOwnerCurrent) =>
      backups.settleScopeRestore(context, previewId, decision, () => {
        lifetime.signal.throwIfAborted();
        assertOwnerCurrent();
      });
    ctx.effect(() => {
      const unregister = registerScopeRestore(settle);
      return () => unregister?.();
    });
  }
  ctx.effect(() => () => {
    lifetime.abort();
    imports.dispose();
    backups.dispose();
    return store.idle();
  });
  const snapshot = async (bookId: string) => {
    await store.idle();
    return store.snapshot(bookId);
  };
  const projection = async (bookId: string) => {
    await store.idle();
    const { state, sourceVersion } = store.readModel(bookId);
    const read = <T>(businessDay: string, query: string, schema: z.ZodType<T>, compute: () => T) =>
      aggregate(
        store.files,
        { vaultId: api.vault.vaultId, bookId, sourceVersion, businessDay, timeZone: state.zone },
        query,
        schema,
        compute,
      );
    return { state, read };
  };
  const currentSnapshot = async ({ bookId, expectedRevision }: { bookId: string; expectedRevision: string }) => {
    const state = await snapshot(bookId);
    if (state.book.revision !== expectedRevision) throw errors.versionConflict(state.book.revision);
    return state;
  };
  const change = <T>(
    context: CapabilityContext,
    input: { bookId: string; expectedRevision: string },
    update: (state: BookState, steps: OpStep[]) => T,
  ) =>
    store.change(context, input.bookId, input.expectedRevision, (state, steps) => {
      requireActiveBook(state);
      return update(state, steps);
    });
  api.defineCapability(
    bindCapability(descriptors.list, async () => {
      await store.idle();
      return store.list();
    }),
  );
  api.defineCapability(bindCapability(descriptors.create, (context, input) => store.create(context, input)));
  api.defineCapability(bindCapability(descriptors.open, (context, { bookId }) => store.open(context, bookId)));
  api.defineCapability(
    bindCapability(descriptors.update, (context, { bookId, expectedRevision, name }) =>
      store.rename(context, bookId, expectedRevision, name),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.archive, (context, { bookId, expectedRevision }) =>
      store.setStatus(context, bookId, expectedRevision, "archived"),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.restore, (context, { bookId, expectedRevision }) =>
      store.setStatus(context, bookId, expectedRevision, "active"),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.previewRemoval, async (_context, { bookId }) => {
      await store.idle();
      return store.previewRemoval(bookId);
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.remove, (context, { bookId, expectedRevision, confirmedName }) =>
      store.remove(context, bookId, expectedRevision, confirmedName),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.accounts, async (_context, { bookId }) => {
      const { state, read } = await projection(bookId);
      const day = store.businessDate(state.zone);
      return read(day, "accounts", AccountsView, () => accountsView(state, day));
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.report, async (_context, input) => {
      const { state, read } = await projection(input.bookId);
      return read(store.businessDate(state.zone), "report:" + canonicalJson(input), ReportView, () =>
        report(state, input),
      );
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.overviewActivity, async (_context, { bookId }) => {
      const { state, read } = await projection(bookId);
      const loans = loanList(store, state);
      const businessDate = loans.businessDate;
      const budgetTotals = read(
        businessDate,
        "budgetTotals",
        OverviewActivity.shape.budgetTotals,
        () => budgetOverview(state, { bookId, year: businessDate.slice(0, 4), month: businessDate.slice(5, 7) }).totals,
      );
      const schedules = recurring.list(state).rows;
      const enabled = schedules.flatMap(({ plan }) => (plan?.intent === "enabled" ? [plan] : []));
      const nextTimes = enabled
        .flatMap(({ availability, nextAt }) => (availability.state === "ready" && nextAt ? [nextAt] : []))
        .sort();
      return {
        revision: state.book.revision,
        businessDate,
        budgetTotals,
        recurring: {
          rules: schedules.length,
          enabled: enabled.length,
          nextAt: nextTimes[0] ?? null,
          failedPeriods: schedules.reduce(
            (count, { periods }) => count + periods.filter(({ state }) => state === "failed").length,
            0,
          ),
        },
        loans: {
          count: loans.rows.length,
          installments: loans.rows.reduce((count, loan) => count + loan.definition.months, 0),
          generated: loans.rows.reduce((count, loan) => count + loan.generated, 0),
        },
      };
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.references, async (context, { bookId, owner }) => {
      const state = await snapshot(bookId);
      return { revision: state.book.revision, rows: await references.resolve(context, referencesFor(state, owner)) };
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.openReference, async (context, { bookId, owner, referenceId }) =>
      references.get(context, await snapshot(bookId), owner, referenceId),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.setReference, async (context, input) => {
      const resource = await references.select(context, input.resource);
      return change(context, input, (state) => saveReference(state, input, resource));
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.removeReference, (context, input) =>
      change(context, input, (state) => removeReference(state, input.owner, input.referenceId)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.draftReview, async (_context, input) =>
      draftReview(await snapshot(input.bookId), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.saveReview, async (context, input) =>
      references.createReview(context, await currentSnapshot(input), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.reportPreferences, async (_context, { bookId }) => {
      const state = await snapshot(bookId);
      return { revision: state.book.revision, cards: state.reportCards };
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.saveReportPreferences, (context, input) =>
      change(context, input, (state) => {
        state.reportCards = input.cards;
        return { revision: state.book.revision, cards: state.reportCards };
      }),
    ),
  );
  api.defineCapability(
    bindCapability(
      descriptors.holidays,
      async (_context, { bookId, year }) => (await snapshot(bookId)).holidays[year] ?? null,
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.saveHolidays, (context, input) =>
      change(context, input, (state) => {
        state.holidays[input.data.year] = input.data;
        return input.data;
      }),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.budgets, async (_context, input) => budgetOverview(await snapshot(input.bookId), input)),
  );
  api.defineCapability(
    bindCapability(descriptors.budgetDetail, async (_context, input) =>
      budgetDetail(store, await snapshot(input.bookId), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.saveBudgets, (context, input) =>
      change(context, input, (state) => saveBudgets(state, input)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.removeBudget, (context, input) =>
      change(context, input, (state) => removeBudget(state, input.budgetId)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.copyBudgets, (context, input) =>
      change(context, input, (state) => copyBudgets(state, input)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.recurring, async (_context, { bookId }) => recurring.list(await snapshot(bookId))),
  );
  api.defineCapability(
    bindCapability(descriptors.createRecurring, (context, input) => recurring.create(context, input)),
  );
  api.defineCapability(
    bindCapability(descriptors.editRecurringCalendar, (context, input) => recurring.editCalendar(context, input)),
  );
  api.defineCapability(
    bindCapability(descriptors.ensureRecurring, (context, { bookId, ruleId }) =>
      recurring.ensure(context, bookId, ruleId),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.previewRecurring, async (_context, { bookId, ruleId }) => {
      await store.idle();
      return recurring.preview(bookId, ruleId);
    }),
  );
  api.defineCapability(bindCapability(descriptors.retryRecurring, (context, input) => recurring.retry(context, input)));
  api.defineCapability(
    bindCapability(descriptors.loans, async (_context, { bookId }) => loanList(store, await snapshot(bookId))),
  );
  api.defineCapability(bindCapability(descriptors.quoteLoan, (_context, input) => loanSchedule(input)));
  api.defineCapability(
    bindCapability(descriptors.createLoan, (context, input) =>
      change(context, input, (state) => saveLoan(state, input)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.previewLoan, async (_context, input) =>
      previewLoan(store, await snapshot(input.bookId), input),
    ),
  );
  api.defineCapability(bindCapability(descriptors.confirmLoan, (context, input) => confirmLoan(store, context, input)));
  api.defineCapability(
    bindCapability(descriptors.removeLoan, (context, input) =>
      change(context, input, (state) => removeLoan(state, input.loanId)),
    ),
  );
  api.defineCapability(bindCapability(descriptors.exportBackup, (context, input) => backups.export(context, input)));
  api.defineCapability(bindCapability(descriptors.inspectBackup, (context, input) => backups.preview(context, input)));
  api.defineCapability(
    bindCapability(descriptors.cancelBackup, (context, { previewId }) => backups.cancel(context, previewId)),
  );
  api.defineCapability(
    bindCapability(descriptors.backupStatus, (context, { previewId }) => backups.status(context, previewId)),
  );
  api.defineCapability(bindCapability(descriptors.confirmBackup, (context, input) => backups.confirm(context, input)));
  api.defineCapability(
    bindCapability(descriptors.addAccount, (context, input) =>
      change(context, input, (state) =>
        createAccount(state, input.account, input.openingMinor, input.effectiveBusinessDate),
      ),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.updateAccount, (context, input) =>
      change(context, input, (state) => updateAccount(state, input.accountId, input.account)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.accountState, (context, input) =>
      change(context, input, (state) => {
        const row = account(state, input.accountId);
        row.status = input.status;
        return row;
      }),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.previewBase, async (_context, input) =>
      previewBalance(await currentSnapshot(input), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.confirmBase, (context, input) =>
      change(context, input, (state) => {
        const preview = previewBalance(state, input);
        if (preview.replacedRevision !== input.replacedRevision)
          throw errors.versionConflict(preview.replacedRevision ?? state.book.revision);
        return addBase(state, input.accountId, input.effectiveBusinessDate, input.balanceMinor);
      }),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.dictionary, (context, input) =>
      change(context, input, (state) => saveDictionary(state, input)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.records, async (_context, input) =>
      recordsPage(store, await snapshot(input.bookId), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.record, async (_context, { bookId, recordId }) =>
      viewRecord(store, await snapshot(bookId), recordId),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.createRecord, (context, input) =>
      change(context, input, (state) => saveRecord(state, input.record, input.title)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.updateRecord, (context, input) =>
      change(context, input, (state) =>
        saveRecord(state, input.record, input.title, findRecord(state, input.recordId, input.recordRevision)),
      ),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.cloneRecord, (context, input) =>
      change(context, input, (state) =>
        duplicateRecord(state, findRecord(state, input.recordId, input.recordRevision)),
      ),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.previewBatch, async (_context, input) =>
      previewBatch(await currentSnapshot(input), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.confirmBatch, (context, { previewId, ...input }) =>
      change(context, input, (state) => {
        if (previewBatch(state, input).previewId !== previewId) throw errors.invalidInput("请重新预览批量变更");
        return applyBatch(state, input);
      }),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.upload, (context, input) =>
      change(context, input, (state, steps) => uploadAttachment(state, steps, input)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.attachment, async (_context, { bookId, attachmentId }) =>
      readAttachment(store, await snapshot(bookId), attachmentId),
    ),
  );
  api.defineCapability(bindCapability(descriptors.importPreview, (context, input) => imports.preview(context, input)));
  api.defineCapability(bindCapability(descriptors.importResolve, (context, input) => imports.resolve(context, input)));
  api.defineCapability(bindCapability(descriptors.importCancel, (context, input) => imports.cancel(context, input)));
  api.defineCapability(bindCapability(descriptors.importConfirm, (context, input) => imports.confirm(context, input)));
  api.defineCapability(bindCapability(descriptors.importStatus, (context, input) => imports.status(context, input)));
  api.defineCapability(
    bindCapability(descriptors.mappings, async (_context, { bookId }) => {
      const state = await snapshot(bookId);
      return { revision: state.mappingRevision, rules: state.mappings };
    }),
  );
  api.defineCapability(
    bindCapability(descriptors.saveMappings, (context, input) => imports.saveMappings(context, input)),
  );
  api.defineCapability(
    bindCapability(descriptors.exportCsv, async (_context, { bookId, filters }) =>
      exportCsv(await snapshot(bookId), filters),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.duplicates, async (_context, input) =>
      duplicateCandidates(await snapshot(input.bookId), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.previewMerge, async (_context, input) =>
      previewMerge(await currentSnapshot(input), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.confirmMerge, (context, input) =>
      change(context, input, (state) => merge(state, input)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.offsetCandidates, async (_context, input) =>
      offsetCandidates(await snapshot(input.bookId), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.previewOffset, async (_context, input) =>
      previewOffset(await currentSnapshot(input), input),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.confirmOffset, (context, input) =>
      change(context, input, (state) => addOffset(state, input)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.offsetGroup, async (_context, { bookId, recordId }) =>
      groupView(await snapshot(bookId), recordId),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.undoOffset, (context, input) =>
      change(context, input, (state) => undoOffset(state, input)),
    ),
  );
  api.defineCapability(
    bindCapability(descriptors.clearLegacyOffset, (context, input) =>
      change(context, input, (state) => {
        findRecord(state, input.recordId);
        const cleared = state.legacyOffsetRecordIds.includes(input.recordId);
        state.legacyOffsetRecordIds = state.legacyOffsetRecordIds.filter((id) => id !== input.recordId);
        return { cleared };
      }),
    ),
  );
}
