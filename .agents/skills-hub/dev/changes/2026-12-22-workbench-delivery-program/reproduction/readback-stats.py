import hashlib, json, math, pathlib, sys
from collections import Counter
from collections.abc import Mapping
from pathlib import Path
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def nearest(xs,p):
    return sorted(xs)[math.ceil(len(xs)*p)-1] if xs else None
def editor_receipt(journal, stage, run_ok):
    # Check only the synthetic run's original observations; no identifiers or
    # content in output. A late read never qualifies the original lost receipt.
    wanted = {"editor.window89", "editor.write", "editor.network", "editor.dispatch"}
    rows = []
    with journal.open(encoding="utf-8") as stream:
        for line in stream:
            event = json.loads(line)
            if event.get("phase") != "editor":
                continue
            kind, name = event.get("type"), event.get("name")
            if (kind == "detail" and name in wanted) or (kind == "sample" and name in {
                "editor.key", "editor.legacy89", "editor.persist", "editor.terminal",
            }) or kind == "summary":
                rows.append(event)

    def selected(kind, name=None):
        return [r for r in rows if r["type"] == kind and (name is None or r.get("name") == name)]
    def one(items):
        return items[0] if len(items) == 1 else {}
    def detail(name):
        return one(selected("detail", name)).get("data", {})
    def finite(value):
        return type(value) in (int, float) and math.isfinite(value)
    def key_signature(items):
        return [(r.get("meta", {}).get("i"), r.get("status"), r.get("ms")) for r in items]

    cutoff, write, network, dispatch = (detail(n) for n in (
        "editor.window89", "editor.write", "editor.network", "editor.dispatch"))
    legacy = one(selected("sample", "editor.legacy89"))
    save = one([r for r in network.get("records", []) if r.get("kind") == "notes.save"])
    seq = save.get("seq")
    engine = one([r for r in dispatch.get("rows", []) if seq is not None and r.get("seq") == seq])
    net_state, keys = network.get("state", {}), selected("sample", "editor.key")
    summary = one(selected("summary"))
    report_keys = [r for r in stage["samples"] if r["name"] == "editor.key"]
    flags = {
        "stableCompleteRun": run_ok and stage.get("done") is True and stage.get("exit", {}).get("code") == 0,
        "window89": (cutoff.get("status") == "ok" and cutoff.get("limitMs") == 89000
                     and cutoff.get("titleVisible") is True and finite(cutoff.get("ms"))
                     and 0 <= cutoff["ms"] <= 89000 and legacy.get("status") == "ok"
                     and legacy.get("ms") == cutoff["ms"]),
        "singleOriginalWrite": (type(seq) is int and seq > 0 and write.get("saves") == net_state.get("saves") == 1
                                and write.get("seq") == net_state.get("saveSeq") == seq
                                and all(save.get(k) is True for k in ("target", "writeIdentified", "sameVersion", "exactBody"))),
        "originalResponse": (write.get("write") == "receipt" and net_state.get("receipt") is True
                             and save.get("httpOK") is True and save.get("verified") is True
                             and save.get("business") == "ok" and "error" not in save
                             and finite(save.get("finishedMs")) and finite(save.get("decodedMs"))),
        "dispatcherPair": (engine.get("business") == "ok" and finite(engine.get("enterMs"))
                           and finite(engine.get("leaveMs")) and engine["leaveMs"] >= engine["enterMs"]
                           and seq not in dispatch.get("notObserved", [])),
        "keys": (len(keys) == 20 and [r.get("meta", {}).get("i") for r in keys] == list(range(20))
                 and all(r.get("status") == "ok" and finite(r.get("ms")) and r["ms"] >= 0
                         and r.get("evidence", {}).get("domMs") == r["ms"] for r in keys)),
        "journalAgrees": (key_signature(report_keys) == key_signature(keys) and
                          summary.get("totals") == stage["totals"] and
                          summary.get("fullReadback") is True and stage.get("fullReadback") is True),
    }
    for name in ("editor.persist", "editor.terminal"):
        record = one(selected("sample", name))
        proof = record.get("evidence", {})
        flags[name] = (record.get("status") == "ok" and all(proof.get(k) is True for k in
                       ("fullReadback", "apiMatch", "diskMatch", "changedVersion")) and
                       (name == "editor.terminal" or (proof.get("matchedReceipt") is True and proof.get("uiSaved") is True)))
    eligible = all(flags.values())
    return {"eligible": eligible, "checks": flags, "rawKeyStatus": dict(Counter(k.get("status") for k in keys)),
            "windowStatus": cutoff.get("status", "not-observed"),
            "writeStatus": write.get("write", "not-observed"),
            "originalDispatcherSeen": bool(engine), "originalDispatcherOutcome": engine.get("business"),
            "keyDomP95Ms": nearest([r["ms"] for r in keys], .95) if eligible else None}
def analyze(path):
    raw=json.loads(path.read_text(encoding="utf-8"))
    if raw["schema"]!=2 or raw["experiment"]!="A01-E2-calibrated":
        raise ValueError("Wrong input")
    incomplete=[]
    result=dict(id=raw["id"],sha=raw["sha"],report=digest(path),
                journal=digest(path.with_name("events.ndjson")),state=raw["state"],
                environment={k:v for k,v in raw["host"].items() if k!="start"},
                phases=raw["phases"],clock=raw["clock"],memory=raw["memory"],driver=raw["driver"],
                lockfile=raw["lockfile"],resourceBudget=raw.get("resourceBudget"),errors=incomplete,stages={})
    if not (raw["sha"]==raw.get("endSha") and raw.get("productClean") and raw.get("driverUnchanged") and raw["state"]=="complete"):
        incomplete.append("run")
    # The supervisor records package as three ordered workers (including skipped
    # workers), not a single stage. Require the exact planned sequence.
    expected_stages = [stage for phase in raw["phases"]
                       for stage in (("prepare", "import", "cancel") if phase == "package" else (phase,))]
    if [s["name"] for s in raw["stages"]] != expected_stages:
        incomplete.append("phases")
    for s in raw["stages"]:
        n=s["name"]
        exitrow=next((d["data"] for d in s["details"] if d["name"]=="workerExit"),{})
        sig=json.dumps([[r["name"],r.get("meta")] for r in s["samples"]],sort_keys=True,separators=(",",":")).encode()
        out=dict(totals=s["totals"],workerPeakBytes=exitrow.get("peak"),workerLastRssBytes=exitrow.get("rss"),
            inputSha=hashlib.sha256(sig).hexdigest(),metrics={})
        result["stages"][n]=out
        counts=Counter(r["status"] for r in s["samples"])
        if any(counts[k]!=v for k,v in s["totals"].items()) or not s.get("done") or not out["workerPeakBytes"] or s.get("exit",{}).get("code")!=0:
            incomplete.append(n+" continuity")
        for label,metrics in s["series"].items():
            records=[r for r in s["samples"] if r["name"]==label]
            timing=[r["ms"] for r in records if r["status"]=="ok"]
            ok=len(timing)
            if metrics["ms"]["p95"]!=nearest(timing,.95) or metrics["success"]!=ok or ok!=len(records):
                incomplete.append(n+"/"+label)
            out["metrics"][label]={"success":ok,"failed":metrics["failed"],"timeout":metrics["timeout"],"skipped":metrics["skipped"],
                "p50":nearest(timing,.50),"p95":nearest(timing,.95),"max":max(timing,default=None),
                "rssAfterMax":max((r.get("after",{}).get("rss",0) for r in records),default=None)}
        if n=="editor":
            audit = editor_receipt(path.with_name("events.ndjson"), s, "run" not in incomplete)
            out["editorReceipt"] = audit
            key = out["metrics"].get("editor.key", {})
            if not audit["eligible"] or key.get("p95") != audit["keyDomP95Ms"]:
                incomplete.append("editor/original-receipt")
                for metric in ("p50", "p95", "max"):
                    key[metric] = None
                audit["eligible"], audit["keyDomP95Ms"] = False, None
        if n=="watch":
            trace=next((d["data"] for d in s["details"] if d["name"]=="watch.trace"),{})
            out["watch"]={k:trace.get(k) for k in ("seen","missingCount","duplicates","allEventsMs","intervalMs","lagMs")}
            if trace.get("missingCount")!=0 or trace.get("seen")!=2000: incomplete.append("watch coverage")
    return result
reports=[analyze(Path(p)) for p in sys.argv[1:]]
if len(reports) not in [1,2]:raise ValueError("Supply one or two reports")
diff=[]
if len(reports)==2:
    a,b=reports
    diff=[k for k in ("environment","phases","clock","memory","driver","resourceBudget") if a[k]!=b[k]]
    diff+=[n+" inputs" for n in a["stages"] if a["stages"][n]["inputSha"]!=b["stages"].get(n,{}).get("inputSha")]
print(json.dumps(dict(reports=reports,mismatches=diff),ensure_ascii=False,indent=2))
if diff or any(r["errors"] for r in reports):sys.exit(1)