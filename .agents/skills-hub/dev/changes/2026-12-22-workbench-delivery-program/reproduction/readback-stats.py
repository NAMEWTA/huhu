import hashlib, json, math, pathlib, sys
from collections import Counter
from collections.abc import Mapping
from pathlib import Path
def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
def nearest(xs,p):
    return sorted(xs)[math.ceil(len(xs)*p)-1] if xs else None
def analyze(path):
    raw=json.loads(path.read_text(encoding="utf-8"))
    if raw["schema"]!=2 or raw["experiment"]!="A01-E2-calibrated":
        raise ValueError("Wrong input")
    incomplete=[]
    result=dict(id=raw["id"],sha=raw["sha"],report=digest(path),
                journal=digest(path.with_name("events.ndjson")),state=raw["state"],
                environment={k:v for k,v in raw["host"].items() if k!="start"},
                phases=raw["phases"],clock=raw["clock"],memory=raw["memory"],driver=raw["driver"],
                lockfile=raw["lockfile"],errors=incomplete,stages={})
    if not (raw["sha"]==raw.get("endSha") and raw.get("productClean") and raw.get("driverUnchanged") and raw["state"]=="complete"):
        incomplete.append("run")
    if [s["name"] for s in raw["stages"]]!=raw["phases"]:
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
    diff=[k for k in ("environment","phases","clock","memory","driver") if a[k]!=b[k]]
    diff+=[n+" inputs" for n in a["stages"] if a["stages"][n]["inputSha"]!=b["stages"].get(n,{}).get("inputSha")]
print(json.dumps(dict(reports=reports,mismatches=diff),ensure_ascii=False,indent=2))
if diff or any(r["errors"] for r in reports):sys.exit(1)