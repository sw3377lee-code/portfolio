import { editorLayout } from "./editor-layout.mjs";
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import assert from "node:assert/strict";

const browserPath = "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe";
const profile = await mkdtemp(join(tmpdir(), "siwoo-browser-test-"));
const browser = spawn(browserPath, [
  "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { windowsHide:true, stdio:["ignore","ignore","pipe"] });
let socket;
try {
  const endpoint = await new Promise((resolve,reject)=>{
    let text="";
    const timer=setTimeout(()=>reject(new Error("브라우저 시작 시간 초과")),20000);
    browser.stderr.on("data",chunk=>{
      text+=chunk.toString();
      const match=text.match(/DevTools listening on (ws:\/\/\S+)/);
      if(match){clearTimeout(timer);resolve(match[1]);}
    });
    browser.once("exit",()=>{clearTimeout(timer);reject(new Error("브라우저가 예기치 않게 종료됐습니다."));});
  });
  socket = new WebSocket(endpoint);
  await new Promise((resolve,reject)=>{socket.addEventListener("open",resolve,{once:true});socket.addEventListener("error",reject,{once:true});});
  let nextId=0;
  const waiting=new Map();
  socket.addEventListener("message",event=>{
    const message=JSON.parse(event.data);
    if(!message.id)return;
    const pending=waiting.get(message.id);
    if(!pending)return;
    waiting.delete(message.id);
    if(message.error) pending.reject(new Error(message.error.message)); else pending.resolve(message.result);
  });
  function call(method,params={},sessionId) {
    const id=++nextId;
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>{waiting.delete(id);reject(new Error(method+" 시간 초과"));},15000);
      waiting.set(id,{resolve:value=>{clearTimeout(timer);resolve(value);},reject:error=>{clearTimeout(timer);reject(error);}});
      socket.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));
    });
  }
  const target=await call("Target.createTarget",{url:"about:blank"});
  const attached=await call("Target.attachToTarget",{targetId:target.targetId,flatten:true});
  const sid=attached.sessionId;
  await call("Page.enable",{},sid);
  await call("Runtime.enable",{},sid);
  for(const width of [360,390,768,1440]){
    await call("Emulation.setDeviceMetricsOverride",{width,height:900,deviceScaleFactor:1,mobile:width<600},sid);
    await call("Page.navigate",{url:"http://127.0.0.1:3000/"+(width===768?"?edit=1":"")},sid);
    let result;
    for(let i=0;i<40;i++){
      await new Promise(resolve=>setTimeout(resolve,250));
      const data=await call("Runtime.evaluate",{returnByValue:true,expression:`(()=>({ready:document.readyState,title:document.body?.innerText||"",hasHero:!!document.querySelector(".hero h1"),scroll:document.documentElement.scrollWidth,viewport:document.documentElement.clientWidth,keywords:[...document.querySelectorAll(".keywords span")].map(e=>({text:e.textContent,width:e.getBoundingClientRect().width,parent:e.parentElement.getBoundingClientRect().width}))}))()`},sid);
      result=data.result.value;
      if(result?.ready==="complete" && result.hasHero)break;
    }
    assert.ok(result?.hasHero,width+"px: 콘텐츠를 불러오지 못했습니다.");
    assert.ok(!result.title.includes("관리자 편집 중"),width+"px: 비로그인 편집 UI가 보입니다.");
    assert.ok(result.scroll<=result.viewport,width+"px: 가로 스크롤이 있습니다 ("+result.scroll+"/"+result.viewport+")");
    for(const keyword of result.keywords) assert.ok(keyword.width<=keyword.parent+1,width+"px: 키워드가 잘립니다.");
    if(width===390){
      await new Promise(resolve=>setTimeout(resolve,700));
      const hasToggle=await call("Runtime.evaluate",{returnByValue:true,expression:"!!document.querySelector('.menu-button')"},sid);
      assert.ok(hasToggle.result.value,"모바일 메뉴 버튼이 없습니다.");
      await call("Runtime.evaluate",{expression:"document.querySelector('.menu-button').click()"},sid);
      await new Promise(resolve=>setTimeout(resolve,100));
      const opened=await call("Runtime.evaluate",{returnByValue:true,expression:"document.querySelector('.menu-button').getAttribute('aria-expanded')"},sid);
      assert.equal(opened.result.value,"true","모바일 메뉴가 열리지 않았습니다.");
      await call("Runtime.evaluate",{expression:"document.querySelector('#site-nav a').click()"},sid);
      await new Promise(resolve=>setTimeout(resolve,100));
      const closed=await call("Runtime.evaluate",{returnByValue:true,expression:"document.querySelector('.menu-button').getAttribute('aria-expanded')"},sid);
      assert.equal(closed.result.value,"false","메뉴 이동 후 닫히지 않았습니다.");
      const screenshot=await call("Page.captureScreenshot",{format:"png"},sid);
      await writeFile(".next/public-layout-390.png",Buffer.from(screenshot.data,"base64"));
      console.log("390px: 모바일 메뉴 열기와 닫기 확인");
    }
    console.log(width+"px: 공개 콘텐츠, 가로 스크롤 및 키워드 확인");
  }
  await editorLayout(call,sid);
} finally {
  if(socket)socket.close();
  browser.kill();
  if(browser.exitCode===null && browser.signalCode===null) await new Promise(resolve=>{browser.once("exit",resolve);setTimeout(resolve,5000).unref();});
  const target=resolve(profile), base=resolve(tmpdir());
  if(dirname(target).toLowerCase()===base.toLowerCase() && basename(target).startsWith("siwoo-browser-test-")) {
    try { await rm(target,{recursive:true,force:true,maxRetries:4,retryDelay:250}); } catch { console.warn("임시 브라우저 프로필 정리에 실패했습니다: "+target); }
  }
}
