// Auxiliary timing only on the exact owned E2 ordinary fixture. Never change
// callback order, values, return/Promise identity, scheduler, or watcher source.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";

const max = 128;
const saneClock = (value) => Number.isFinite(value) && value >= 0;
function replace(target, key, wrapper) {
  const original = target[key], descriptor = Object.getOwnPropertyDescriptor(target, key);
  if (typeof original !== "function" || (descriptor && (!("value" in descriptor) || !descriptor.writable)))
    throw Error("ordinary native observation point unavailable");
  const replacement = function (...args) { return wrapper(original, this, args); };
  target[key] = replacement;
  return () => {
    if (target[key] !== replacement) throw Error("ordinary observation owner changed");
    if (descriptor) Object.defineProperty(target, key, descriptor);
    else delete target[key];
  };
}
/** Injected dependencies are used only for plain schema/observer controls. The
 * actual driver binds the locked Parcel object and real same-root VaultWatcher. */
export function createNativeReceiptObserver({ subscription, watcherPrototype, root, expected, clock = () => performance.now() }) {
  if (typeof root !== "string" || !path.isAbsolute(root) || !(expected instanceof Set) || expected.size === 0 || expected.size > 2000)
    throw Error("invalid ordinary fixture observer scope");
  const absolute = new Set([...expected].map((name) => path.join(root, name)));
  if (absolute.size !== expected.size) throw Error("duplicate ordinary fixture observer scope");
  const native = [], flushes = [], unique = new Set(), undo = [];
  let active = false, stopped = false, overflow = false, scopes = 0, next = 0, activeNative, nested = 0;
  let firstUnflushed = null, lastUnflushed = null, scopedError = 0;
  const timestamp = () => { const v = clock(); if (!saneClock(v)) throw Error("invalid diagnostic clock"); return v; };
  const add = (o,k,fn) => undo.push(replace(o,k,fn));
  const restore = () => {
    active = false;
    if (stopped) return;
    stopped = true;
    for (const release of undo.reverse()) release();
  };
  try {
    add(subscription, "subscribe", (original, self, args) => {
      const [directory, listener] = args;
      if (directory !== root || typeof listener !== "function") return Reflect.apply(original, self, args);
      scopes++;
      const wrapped = function (...eventArgs) {
        if (!active) return Reflect.apply(listener, this, eventArgs);
        const entry = timestamp();
        const [error, events] = eventArgs;
        if (error) { scopedError++; return Reflect.apply(listener, this, eventArgs); }
        if (!Array.isArray(events)) return Reflect.apply(listener, this, eventArgs);
        let matched = 0, created = 0, updated = 0, deleted = 0, other = 0;
        for (const event of events) {
          if (!absolute.has(event?.path)) continue;
          matched++; unique.add(event.path);
          if (event.type === "create") created++;
          else if (event.type === "update") updated++;
          else if (event.type === "delete") deleted++;
          else other++;
        }
        if (!matched) return Reflect.apply(listener, this, eventArgs);
        if (native.length >= max) { overflow = true; return Reflect.apply(listener, this, eventArgs); }
        if (activeNative) nested++;
        const row = { id: ++next, matched, created, updated, deleted, other, entryAt: entry, callbackAt: timestamp(), returnedAt: null, threw: false, schedule: [] };
        const previous = activeNative;
        native.push(row); activeNative = row;
        firstUnflushed ??= row.id; lastUnflushed = row.id;
        try { return Reflect.apply(listener, this, eventArgs); }
        catch (error) { row.threw = true; throw error; }
        finally { row.returnedAt = timestamp(); activeNative = previous; }
      };
      return Reflect.apply(original, self, [directory, wrapped, ...args.slice(2)]);
    });
    add(watcherPrototype, "schedule", (original, self, args) => {
      const row = activeNative;
      if (!active || !row || self?.root !== root) return Reflect.apply(original, self, args);
      if (row.schedule.length >= 4) { overflow = true; return Reflect.apply(original, self, args); }
      const item = { at: timestamp(), returnedAt: null, threw: false };
      row.schedule.push(item);
      try { return Reflect.apply(original, self, args); }
      catch (error) { item.threw = true; throw error; }
      finally { item.returnedAt = timestamp(); }
    });
    add(watcherPrototype, "flushChanges", (original, self, args) => {
      if (!active || self?.root !== root || !(self.pending instanceof Set)) return Reflect.apply(original, self, args);
      const entryAt=timestamp();
      let pendingExpected = 0;
      for (const name of self.pending) if (expected.has(name)) pendingExpected++;
      if (!pendingExpected) return Reflect.apply(original, self, args);
      if (flushes.length >= max) { overflow = true; return Reflect.apply(original, self, args); }
      const row = { id: flushes.length + 1, pendingExpected, firstPriorCallback: firstUnflushed, lastPriorCallback: lastUnflushed, entryAt, at: timestamp(), returnedAt: null, threw: false };
      flushes.push(row); firstUnflushed = null; lastUnflushed = null;
      try { return Reflect.apply(original, self, args); }
      catch (error) { row.threw = true; throw error; }
      finally { row.returnedAt = timestamp(); }
    });
  } catch(error) { restore(); throw error; }
  return {
    arm() { if (active || stopped || scopes !== 1) throw Error("ordinary native subscription not uniquely observed"); active = true; },
    stop() {
      if (!active || stopped) throw Error("ordinary native observer not armed");
      restore();
      return { schema:1, expectedCount:expected.size, scopedSubscriptions:scopes, uniqueObserved:unique.size, overflow, nested, scopedError, native, flushes,
        qualifier:"actual owned fixture callbacks only; wall queue/debounce gap is not blocking; no raw paths, payloads, process data or unknown events" };
    },
    restore,
  };
}
export async function prepareNativeReceiptProbe(dir, burstFile, load) {
  const physical = fs.realpathSync.native(dir);
  if (physical !== dir || !fs.lstatSync(dir).isDirectory()) throw Error("unexpected ordinary fixture root");
  const expected = new Set();
  for (let i=0;i<2000;i++) {
    const file = burstFile(i), n = String(i).padStart(4,"0");
    if (file.path !== `ExternalBurst/ext-${n}.md`) throw Error("ordinary native fixture identity changed");
    expected.add(file.path);
  }
  const require = createRequire(path.resolve("packages/vault/package.json"));
  const subscription = require("@parcel/watcher");
  const {VaultWatcher} = await load("packages/vault/src/watch/watcher.ts");
  return createNativeReceiptObserver({subscription,watcherPrototype:VaultWatcher.prototype,root:dir,expected});
}
