import test from "node:test";
import assert from "node:assert/strict";
import { nativeShortcutReadback } from "./native-shortcut-readback-fragment.mjs";
function fixture(leading) {
  const row=()=>({button:[95,44.95],caption:{box:[35,36],size:11,leading:11*leading,family:"noto-sc"},
      target:{box:[34,20],size:13,leading:13*leading,family:"noto-sc"}});
  return {protocol:1,runtime:{electron:"44.9.1",chromium:"150.0.1111.22"},afterPhysicalAssertions:true,
    separateRendererSample:true,priorSampleLeading:Array(3).fill(leading===1.45),
    layout:{viewport:[1340,840],display:[1600,900],dpr:2,scale:1,fontStatus:"loaded",
      notoFaces:{unloaded:80,loading:0,loaded:13,error:0},card:[320,275.9],shortcuts:Array.from({length:3},row)}};
}
const attachment=(x)=>({name:"B13-native-shortcut-layout-readback",contentType:"application/json",body:Buffer.from(JSON.stringify(x)).toString("base64")});
const input=(x)=>({attachments:[attachment(x)]});
test("exact synthetic old Native metadata: later inherited 1.54 and prior sample all false",()=>{
  const x=fixture(1.54),y=nativeShortcutReadback(input(x),1.54);
  assert.equal(y?.computedFontCategoryOnly,true);assert.deepEqual(y?.priorSampleLeading,[false,false,false]);
  assert.equal(nativeShortcutReadback(input(x),1.45),null);
});
test("exact synthetic new Native metadata: 1.45 and prior sample all true",()=>{
  const x=fixture(1.45),y=nativeShortcutReadback(input(x),1.45);
  assert.equal(y?.afterPhysicalAssertions,true);assert.equal(y?.separateRendererSample,true);
  assert.deepEqual(y?.layout,x.layout);assert.equal(nativeShortcutReadback(input(x),1.54),null);
});
test("missing, duplicate, wrong MIME, noncanonical and oversized attachment refused",()=>{
  const a=attachment(fixture(1.54));
  for(const attachments of [[],[a,a],[{...a,contentType:"text/plain"}],[{...a,body:"A="}],[{...a,body:"A".repeat(8193)}]])
    assert.equal(nativeShortcutReadback({attachments},1.54),null);
});
test("wrong versions, raw UA, paths/unknown font and extra fields withheld",()=>{
  let x=fixture(1.54);x.runtime.electron="44.9.0";assert.equal(nativeShortcutReadback(input(x),1.54),null);
  x=fixture(1.54);x.runtime.chromium="raw UA";assert.equal(nativeShortcutReadback(input(x),1.54),null);
  x=fixture(1.54);x.layout.shortcuts[0].caption.family="private-font";assert.equal(nativeShortcutReadback(input(x),1.54),null);
  x=fixture(1.54);x.layout.extra="private-path";assert.equal(nativeShortcutReadback(input(x),1.54),null);
});
test("missing physical pass, mixed leading, impossible dimensions, and unknown DPR refused",()=>{
  let x=fixture(1.54);x.afterPhysicalAssertions=false;assert.equal(nativeShortcutReadback(input(x),1.54),null);
  x=fixture(1.54);x.priorSampleLeading[1]=true;assert.equal(nativeShortcutReadback(input(x),1.54),null);
  x=fixture(1.54);x.layout.shortcuts[0].button[1]=43.999;assert.equal(nativeShortcutReadback(input(x),1.54),null);
  x=fixture(1.54);x.layout.dpr=null;assert.equal(nativeShortcutReadback(input(x),1.54),null);
  x=fixture(1.54);x.layout.shortcuts[1].target.leading=19;assert.equal(nativeShortcutReadback(input(x),1.54),null);
});
test("separate renderer sample remains separate, font declaration never asserts glyph attribution",()=>{
  const x=fixture(1.45);x.separateRendererSample=false;assert.equal(nativeShortcutReadback(input(x),1.45),null);
  const y=nativeShortcutReadback(input(fixture(1.45)),1.45);
  assert.equal(y?.computedFontCategoryOnly,true);assert.equal(Object.hasOwn(y,"actualGlyphFont"),false);
});
