"""Exact five-file source-format check; only isolated formatter-derived candidates on genuine red."""
from pathlib import Path
import hashlib,json,os,re,subprocess as sp

def sha(data):return hashlib.sha256(data).hexdigest()
def owned_file(p):
    if p.resolve()!=p or not p.is_file() or p.is_symlink() or p.stat().st_size>500000:
        raise RuntimeError("unverified exact format input or output")
    return p.read_bytes()
def main():
    qa=Path(os.environ["GITHUB_WORKSPACE"]).resolve()
    product=Path(os.environ["HUHU_QA_PRODUCT_DIR"]);scratch=Path(os.environ["HUHU_QA_SCRATCH_DIR"])
    if product!=Path.cwd() or product.resolve()!=product or scratch.resolve()!=scratch:
        raise RuntimeError("unverified formatting owners")
    scope=json.loads(owned_file(qa/".github/scripts/workbench-joint-scope.json"))
    if os.environ["HUHU_QA_STAGE"]!="format" or os.environ["HUHU_QA_STAGE_BEFORE"]!=scope["productSource"] or os.environ["HUHU_QA_STAGE_AFTER"]!=scope["productSource"]:
        raise RuntimeError("unverified exact formatter commit")
    files=sorted(scope["changedFiles"])
    if len(files)!=5 or not all(re.fullmatch(r"[A-Za-z0-9_./-]+\.(?:ts|tsx|json)",p) for p in files):
        raise RuntimeError("unverified exact five source files")
    raw={p:owned_file(product/p) for p in files}
    for p,b in raw.items():
        if sha(b)!=scope["changedFiles"][p]["sha256"]:raise RuntimeError("format source mismatch")
    config=owned_file(product/".oxfmtrc.json")
    if sha(config)!=scope["fixedInputs"][".oxfmtrc.json"]["sha256"]:raise RuntimeError("format config mismatch")
    pkg=(product/"node_modules/oxfmt").resolve(strict=True)
    if not pkg.is_relative_to(product/"node_modules"/".pnpm") or json.loads(owned_file(pkg/"package.json"))["version"]!="0.78.0":
        raise RuntimeError("lock installed oxfmt mismatch")
    cli=pkg/"bin/oxfmt"
    owned_file(cli)
    exe=["node",str(cli)]
    r=sp.run([*exe,"--version"],cwd=product,stdout=sp.PIPE,stderr=sp.PIPE,timeout=15)
    if r.returncode or not re.fullmatch(rb"oxfmt(?: version)?\s+0\.78\.0\s*",r.stdout):
        raise RuntimeError("executed oxfmt version unverified")
    def run(cwd,args):
        r=sp.run([*exe,*args],cwd=cwd,stdout=sp.PIPE,stderr=sp.PIPE,timeout=25)
        return r.returncode
    code=run(product,["--check",*files])
    if code not in (0,1):raise RuntimeError("original formatter check did not return normal outcome")
    report={"protocol":1,"sha":scope["productSource"],"tool":"oxfmt@0.78.0","originalCheckExit":code,
        "actualFormattingCandidate":False,"sourceConfigSHA256":sha(config),"entries":[]}
    if code==1:
        root=scratch/"exact-five-format-shadow"
        root.mkdir(mode=0o700)
        (root/".oxfmtrc.json").write_bytes(config)
        for p,data in raw.items():
            f=root/p;f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(data)
        # CLI uses same exact config, same relative names, same installed entry.
        # The source checks are not altered by these candidate-only writes.
        first=run(root,files)
        check=run(root,["--check",*files])
        one={p:owned_file(root/p) for p in files}
        second=run(root,files)
        two={p:owned_file(root/p) for p in files}
        final=run(root,["--check",*files])
        if (first,check,second,final)!=(0,0,0,0) or one!=two or not any(raw[p]!=two[p] for p in files):
            raise RuntimeError("formatter copy or exact idempotence unverified")
        if set(str(f.relative_to(root)) for f in root.rglob("*") if f.is_file())!=set(files+[".oxfmtrc.json"]):
            raise RuntimeError("format derivative contains unexpected files")
        if owned_file(root/".oxfmtrc.json")!=config:
            raise RuntimeError("formatter configuration changed")
        for p in files:
            if owned_file(product/p)!=raw[p]:raise RuntimeError("immutable tested source changed")
            report["entries"].append({"path":p,"sourceSHA256":sha(raw[p]),"outputSHA256":sha(two[p]),"bytes":len(two[p]),"changed":raw[p]!=two[p]})
        report.update(actualFormattingCandidate=True,firstWriteExit=first,firstCheckExit=check,secondWriteExit=second,secondCheckExit=final,idempotent=True)
    output=scratch/"exact-five-format-result.json"
    with output.open("x") as f:json.dump(report,f);f.write("\n")
    # Original source red is always red, even if formatter derivative is complete.
    return code
if __name__=="__main__":
    raise SystemExit(main())
