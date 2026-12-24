import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { check, initial, note, now, sleep, until } from "./common.mjs";
import { checkVault, openNote, ready, requestCapability, saveAndRead, typeEdit, verifyDraft } from "./hosts.mjs";
import { dashboard } from "./measure-e1.mjs";

const button = (scope,name) => scope.getByRole("button",{name,exact:true});
const fixture = (ctx,file) => import(pathToFileURL(path.join(ctx.root,file)).href);
const rpc = async (page,capability,action)=>{
  const [response] = await Promise.all([page.waitForResponse(r=>requestCapability(r.request())===capability),action()]);
  const value = await response.json();
  check(response.ok() && value.ok === true,capability+"-failed");
  return value.data;
};

async function draft(ctx, proof) {
  await openNote(ctx);
  await typeEdit(ctx,proof.input={});
  const verify = async ()=>{
    const current = await ctx.call("notes.read",{path:note});
    check(current.version === ctx.before.version && current.text === initial &&
      current.path===note && readFileSync(path.join(ctx.vault,note),"utf8")===initial,"draft-no-longer-dirty");
    await verifyDraft(ctx);
  };
  await verify();
  proof.manualSave = proof.dirtyAtStart = true;
  return {after:async ()=>{
    await verify();
    check(!ctx.row.traffic.requests.some(r=>r.name==="notes.save"), "unexpected-autosave");
    proof.dirtyAtEnd = true;
    // Exit cleanly only after the sampler has stopped.
    await saveAndRead(ctx);
  }};
}

async function terminal(ctx, proof) {
  const {page} = ctx;
  const {startFakeSsh} = await fixture(ctx,"plugins/ssh/test/fake-server.ts");
  const password = randomUUID();
  let channel,closed = 0,opened = 0;
  const fake = await startFakeSsh({username:"fixture",password,
    onInteractiveShell(ch) {
      channel = ch;
      opened++;
      ch.on("data",()=>{}); // No remote execution, no system shell, no commands.
      ch.write("A01 connected\r\n");
    },
    onShellClose(){ closed++; },
  });
  ctx.fixtureStop = ()=>fake.close();
  ctx.ports.add(fake.port);
  const {hostId} = await ctx.admin("ssh.hosts.configure", {
    name:"A01Loopback",host:"127.0.0.1",port:fake.port,user:"fixture",authKind:"password",expectedRevision:null,
    vaultPassphrase:randomUUID(),credentials:[{purpose:"password",action:"replace",value:password}],
  });
  check(!!hostId,"fixture-host-not-created");
  await page.getByTestId("rail-module-ssh").click();
  const mod = page.getByTestId("ssh-module");
  await mod.waitFor();
  const sidebar = mod.getByRole("complementary",{name:"远程连接",exact:true});
  if (!await sidebar.isVisible()) await button(mod,"主机目录").click();
  await sidebar.getByRole("button",{name:/^A01Loopback 127/}).first().click();
  await button(mod,"连接").click();
  const dialog = page.getByTestId("hostkey-dialog");
  await dialog.waitFor();
  check((await dialog.innerText()).includes(fake.fingerprint),"not-fixture-hostkey");
  await button(dialog,"信任并连接").click();
  const view = mod.locator('[data-testid="terminal-view"][data-state="open"]:visible').first();
  await view.waitFor();
  const verify = async ()=>{
    const status = await ctx.admin("ssh.connections.status");
    check(channel?.writable && !channel.destroyed && opened===1 && !closed && await view.isVisible() &&
      status.some(record=>record.hostId===hostId && record.state==="connected"), "terminal-not-active");
  };
  await verify();
  proof.fingerprintMatched = proof.visibleOpenChannelAtStart = true;
  return {after:async()=>{
    await verify();
    proof.visibleOpenChannelAtEnd = true;
    proof.channelOpens=opened;
    proof.channelCloses = closed;
  }};
}

async function oauth(ctx, proof) {
  const {page} = ctx;
  const {loopbackOAuth} = await fixture(ctx,"plugins/mcp/test/fixtures/mcp-oauth.ts");
  const issuer = await loopbackOAuth();
  ctx.fixtureStop = ()=>issuer.stop();
  check(/^http:\/\/127\.0\.0\.1:\d+\/mcp$/.test(issuer.url),"non-loopback-issuer");
  ctx.ports.add(Number(new URL(issuer.url).port));
  await page.getByTestId("rail-module-mcp").click();
  await page.getByTestId("mcp-module").waitFor();
  const tab = page.getByRole("tab",{name:"外部来源",exact:true});
  const panel = page.getByTestId("gateway-mcp-sources");
  await panel.or(tab).first().waitFor();
  if (!await panel.isVisible()) await tab.click();
  await button(panel,"添加服务").click();
  const form = page.getByRole("dialog",{name:"添加 MCP 服务"});
  await form.getByLabel("服务名称").fill("回环授权");
  await form.getByLabel("稳定命名空间").fill("oauth_page");
  await form.getByLabel("传输").selectOption("streamable-http");
  await form.getByLabel("远端 URL").fill(issuer.url);
  await form.getByLabel("认证方式").selectOption("oauth");
  await button(form,"保存配置").click();
  await form.waitFor({state:"hidden"});
  await button(panel,"查看 回环授权").click();
  await button(panel.getByTestId("mcp-source-detail"),"登录 OAuth").click();
  const dialog = page.getByRole("dialog",{name:"OAuth 登录"});
  await dialog.getByLabel("账号标签").fill("测试账号");
  const {attemptId,authorizationUrl} = await rpc(page,"mcp.oauth.begin",()=>button(dialog,"开始登录").click());
  const link = dialog.getByRole("link",{name:"打开授权页"});
  await link.waitFor();
  // Deliberately leave the flow pending. No navigation, callback, token exchange, or credential publication.
  check(!!attemptId && new URL(authorizationUrl).origin===new URL(issuer.url).origin &&
    new URL(authorizationUrl).pathname==="/authorize" && await link.getAttribute("href")===authorizationUrl, "unexpected-login-link");
  const verify = async ()=>{
    const result = await ctx.call("mcp.oauth.status",{attemptId});
    check(result.attemptId === attemptId && result.state==="waiting" && result.expiresAt>Date.now() &&
      await link.isVisible() && issuer.exchanges===0 && issuer.refreshes===0 && issuer.calls.length===0,"login-not-pending");
  };
  await verify();
  proof.loopbackWaitingAtStart = true;
  return {after:async()=>{
    await verify();
    proof.loopbackWaitingAtEnd = true;
    Object.assign(proof,{sameAttempt:true,exchanges:issuer.exchanges,refreshes:issuer.refreshes,toolCalls:issuer.calls.length});
    const cancelled = await rpc(page,"mcp.oauth.cancel",()=>button(dialog,"取消").click());
    check(cancelled.attemptId === attemptId && cancelled.state==="cancelled","login-cancel");
    proof.cancelled = true;
  }};
}

// Same deterministic no-delivery outcome as automation-tasks-chain.spec.ts.
async function due(ctx, proof) {
  const call = ctx.admin;
  const task = await call("tasks.create",{title:"A01",type:"human"});
  const at = new Date(Date.now()+Math.min(15_000,Math.floor(ctx.duration/2))).toISOString();
  const result = await call("automations.plans.createUser",{
    actionId:"tasks.todo.remind",target:{kind:"task",id:task.id},trigger:{kind:"once",at},
    params:{},intent:"enabled",intentId:randomUUID(),
  });
  check(result.outcome==="completed" && result.plan?.planId,"plan-create");
  const {planId} = result.plan;
  await call("tasks.setStatus",{id:task.id,expectedVersion:task.version,status:"completed"});
  const history = async()=> (await call("automations.plans.history",{planId,limit:10})).occurrences;
  check((await history()).length===0,"already-fired");
  proof.noOccurrenceAtStart = true;
  return {
    during:async start=>{
      proof.scheduledOffsetMs = Date.parse(at)-start.wall;
      check(proof.scheduledOffsetMs>0 && proof.scheduledOffsetMs<ctx.duration,"due-outside-window");
      // Preflight skips may have no actualAt. Bracket the receipt using two
      // private controller reads. Never infer an execution time from scheduledFor.
      const sample = async()=>{
        const fromMs=now()-start.mono;
        const all=await history();
        const entry={fromMs,toMs:now()-start.mono,count:all.length,wallMs:Date.now()-start.wall};
        proof.history.push(entry);
        return {all,entry};
      };
      proof.history=[];
      const due=proof.scheduledOffsetMs;
      await sleep(Math.max(0,start.mono+due-750-now()));
      const pre=await sample();
      check(!pre.all.length && pre.entry.fromMs>0 && pre.entry.toMs<due && pre.entry.wallMs<due,"early-or-unbounded-plan");
      await sleep(Math.max(0,start.mono+ctx.duration*.85-now()));
      const post=await sample();
      const o=post.all[0];
      check(post.entry.fromMs>=due && post.entry.toMs<ctx.duration && post.entry.wallMs>=due &&
        post.entry.wallMs<ctx.duration,"plan-outside-window");
      check(post.all.length===1 && o.plan.planId===planId && o.timing.trigger==="scheduled" &&
        o.timing.scheduledFor===at && o.state==="skipped" && o.reason==="task-completed","scheduled-receipt");
      const actual=o.actualAt==null?null:Date.parse(o.actualAt)-start.wall;
      proof.receipt={scheduled:true,state:o.state,reason:o.reason,actualOffsetMs:actual,
        observedIntervalMs:[pre.entry.fromMs,post.entry.toMs],exactTimeVerified:actual!==null && actual>=due && actual<=post.entry.wallMs};
      if (actual!==null) check(proof.receipt.exactTimeVerified,"early-or-late-actual");
      ctx.occurrence=o.occurrenceId;
      check(!!ctx.occurrence,"missing-occurrence");
    },
    after:async()=>{
      const all=await history();
      check(all.length===1 && all[0].occurrenceId===ctx.occurrence && all[0].reason==="task-completed" &&
        all[0].state==="skipped","occurrence-changed");
      proof.sameOccurrence=true;
      check((await call("notifications.list")).length===0,"unexpected-notification");
      proof.notifications=0;
    },
  };
}

// Hold the original socket itself, including when Desktop attached after the
// handshake. Never infer stream continuity just from a cached Home screen.
export async function observeStream(ctx) {
  const {cdp}=ctx;
  const objectGroup="a01-events";
  const proto=await cdp.send("Runtime.evaluate",{expression:"WebSocket.prototype",objectGroup});
  const find=async()=>{
    const {objects}=await cdp.send("Runtime.queryObjects",{prototypeObjectId:proto.result.objectId,objectGroup});
    const {result,exceptionDetails}=await cdp.send("Runtime.callFunctionOn",{
      objectId:objects.objectId,objectGroup,arguments:[{value:ctx.eventOrigin}],
      functionDeclaration:String(function(origin){
        const list=this.filter(ws=>{
          if (!(ws instanceof WebSocket) || ws.readyState!==WebSocket.OPEN) return false;
          const url=new URL(ws.url);
          return url.origin===origin && url.pathname==="/ws/events";
        });
        if (list.length===1) return list[0];
      }),
    });
    check(!exceptionDetails && result.objectId,"expected-one-event-stream");
    return result.objectId;
  };
  const original=await find();
  let observed=original;
  const proof=ctx.row.stream={openAtStart:true};
  async function inspect(id,close=false) {
    const {result,exceptionDetails}=await cdp.send("Runtime.callFunctionOn",{
      objectId:id,returnByValue:true,arguments:[{value:close}],
      functionDeclaration:String(function(close){
        if (close && this.readyState===WebSocket.OPEN) {
          this.addEventListener("close",()=>performance.mark("a01-ws-closed"),{once:true});
          this.close(4000);
        }
        return {state:this.readyState,resumed:/^\d+$/.test(new URL(this.url).searchParams.get("lastSeq")??"")};
      }),
    });
    check(!exceptionDetails && result.value,"socket-inspection");
    return result.value;
  }
  return {
    close:async()=>{
      check((await inspect(original)).state===1,"original-closed-early");
      await inspect(original,true);
    },
    rememberResumed:async()=>{
      observed=await find();
      const current=await inspect(observed);
      check(current.resumed && current.state===1 && (await inspect(original)).state===3,"resumed-stream-state");
    },
    verify:async()=>{
      const old=await inspect(original);
      const live=await find();
      const {result}=await cdp.send("Runtime.callFunctionOn",{objectId:observed,
        functionDeclaration:"function(other){return this===other}",arguments:[{objectId:live}],returnByValue:true});
      proof.sameObservedSocket=result.value===true;
      check(proof.sameObservedSocket,"stream-replaced-after-observation");
      const last=await inspect(live);
      const reconnect=ctx.scenario==="disconnect_reconnect";
      Object.assign(proof,{originalOpenAtEnd:old.state===1,openAtEnd:last.state===1,resumed:last.resumed});
      check(last.state===1 && (reconnect ? old.state===3 && last.resumed : old.state===1),"event-stream-changed");
      await cdp.send("Runtime.releaseObjectGroup",{objectGroup});
    },
  };
}

async function reconnect(ctx,proof) {
  return {
    during:async start=>{
      await sleep(Math.min(ctx.duration/5,5000));
      proof.closeRequestMs=now()-start.mono;
      await ctx.stream.close();
      const events=ctx.row.traffic.sockets;
      const handshake=await until(async()=>{
        const resumed=events.find(e=>e.action==="resumed-101" && e.atMs>=proof.closeRequestMs);
        if (resumed && await ctx.page.evaluate(()=>performance.getEntriesByName("a01-ws-closed").length===1)) return resumed;
      },Math.min(12000,ctx.duration/2),"ws-resume",40);
      await ctx.stream.rememberResumed();
      proof.closeEvent=true;
      proof.connection=handshake.connection;
      proof.reopenedMs=handshake.atMs;
      proof.controllerTaskAtMs=now()-start.mono;
      const task=await ctx.admin("tasks.create",{title:"A01 reconnect",type:"human"});
      const delivered=await until(()=>ctx.taskEvents.find(e=>e.id===task.id && e.connection===proof.connection &&
        e.atMs>=proof.controllerTaskAtMs),5000,"ws-event",30);
      proof.deliveredMs=delivered.atMs;
      check(proof.deliveredMs<ctx.duration,"delivery-outside-window");
      proof.taskEventMatched=true;
    },
    after:async()=>{
      const sockets=ctx.row.traffic.sockets;
      const opened=sockets.filter(e=>e.eventStream && e.action==="created");
      check(opened.length===1 && opened[0].connection===proof.connection && opened[0].atMs>=proof.closeRequestMs &&
        !sockets.some(e=>e.action==="closed" && e.connection===proof.connection) &&
        sockets.filter(e=>e.action==="resumed-101").length===1,"ambiguous-resume");
      await ready(ctx);
      await checkVault(ctx);
      proof.sameDocument=true;
    },
  };
}
export async function setupState(ctx) {
  const proof = ctx.row.proof = {};
  const work = {dirty_draft:draft,active_terminal:terminal,oauth_pending:oauth,plan_due:due,disconnect_reconnect:reconnect};
  if (Object.hasOwn(work,ctx.scenario)) return work[ctx.scenario](ctx,proof);
  check(ctx.scenario==="idle_clean","unknown-state");
  async function clean() {
    await dashboard(ctx);
    check(!await ctx.page.locator('[data-save-state="dirty"],[data-testid="terminal-view"],dialog[open]').count() &&
      (await ctx.call("tasks.list",{status:["open"]})).length===0, "unexpected-active-work");
  }
  await clean();
  proof.cleanStart = true;
  return {after:async()=>{await clean();proof.cleanEnd=true;}};
}
