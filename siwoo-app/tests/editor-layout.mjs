import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

// Mount the actual client components in a separate React root. Use the page's
// styles and no credentials. The fixture cannot submit to a Supabase project.
function fixture() {
  const read = path => readFileSync(path,"utf8");
  const modules = {};
  for (const name of ["react","react-dom","react-dom-client","scheduler","react-jsx-runtime"]) {
    const pkg = name === "react-dom-client" ? "react-dom" : name === "react-jsx-runtime" ? "react" : name;
    const id = name === "react-jsx-runtime" ? "react/jsx-runtime" : name;
    modules[id] = read("node_modules/"+pkg+"/cjs/"+name+".production.js");
  }
  for (const name of ["edit-panel","admin-editor","entry-details"]) {
    modules[name] = ts.transpileModule(read("components/"+name+".tsx"),{
      compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},
    }).outputText;
  }
  const sources = Object.entries(modules).map(([id,source]) =>
    JSON.stringify(id)+":function(exports,require){\n"+source+"\n}").join(",");
  return `(() => {
    const sources = {${sources}};
    const cache = {"next/navigation":{useRouter:()=>({})},"./avatar-manager":{},"./media-manager":{},
      "@/lib/upload-image":{},"@supabase/ssr":{},"@/lib/delete-entry":{}};
    function load(id) {
      if (!cache[id]) { cache[id]={}; sources[id](cache[id],load); }
      return cache[id];
    }
    const h = load("react").createElement;
    const root = document.createElement("section");
    root.className="section wrap";
    root.id="editor-test";
    document.body.appendChild(root);
    const entry = {section:"certificate",title:"테스트",tags:["파이썬"],end_date:"2026-04-01",hours:0,external_url:"javascript:bad()"};
    const editor = h(load("admin-editor").default,{scope:"certificate",entries:[],assets:[],profile:{}});
    const panel = h(load("edit-panel").default,{label:"수정 · 추가",title:"자격증"},editor);
    const info = h(load("entry-details").default,{entry,assets:[{id:"pdf",original_name:"sample.pdf",mime_type:"application/pdf"}]});
    load("react-dom-client").createRoot(root).render(h("div",{},panel,info));
    window.testPanel = selector => root.querySelector(selector);
    window.confirm=()=>false;
  })()`;
}

export async function editorLayout(call,sid) {
  const run = async expression => {
    const data=await call("Runtime.evaluate",{expression,returnByValue:true},sid);
    if(data.exceptionDetails)throw Error(data.exceptionDetails.exception?.description||data.exceptionDetails.text);
    return data.result.value;
  };
  const wait = async expression => {
    for(let i=0;i<50;i++){
      if(await run(expression))return;
      await new Promise(resolve=>setTimeout(resolve,50));
    }
    assert.fail(expression);
  };
  await run(fixture());
  await wait("!!testPanel('.edit-trigger')");
  assert.ok(await run(`["# 파이썬","2026-04-01까지","0시간","sample.pdf"].every(t=>testPanel("div").innerText.includes(t)) && !testPanel("a[href^=javascript]")`));
  for(const width of [360,390,768,1440]){
    await call("Emulation.setDeviceMetricsOverride",{width,height:800,deviceScaleFactor:1,mobile:width<600},sid);
    await run("testPanel('.edit-trigger').click()");
    await wait("!!testPanel('dialog:modal')");
    const box=await run(`(()=>{const d=testPanel("dialog");return [d.offsetWidth,d.offsetHeight,d.scrollWidth<=d.clientWidth,d.contains(document.activeElement)]})()`);
    assert.ok(box[2] && box[3], width+"px overflow/focus "+box);
    if(width<600)assert.deepEqual(box.slice(0,2),[width,800]);
    else assert.ok(box[0]<width && box[1]<800);
    await run(`testPanel('input[name=entry-title]').focus()`);
    await call("Input.insertText",{text:"입력 유지"},sid);
    await wait("!!testPanel('[data-dirty=true]')");
    await run("testPanel('.edit-toolbar button').click()");
    assert.equal(await run("testPanel('dialog[open] input[name=entry-title]')?.value"),"입력 유지");
    await run("window.confirm=()=>true");
    for(const type of ["keyDown","keyUp"])await call("Input.dispatchKeyEvent",{type,key:"Escape",code:"Escape",windowsVirtualKeyCode:27},sid);
    await wait("!testPanel('dialog[open]') && document.activeElement===testPanel('.edit-trigger')");
    await run("window.confirm=()=>false");
    console.log(width+"px: 편집창 크기, 포커스, 미저장 확인 및 Escape 닫기 통과");
  }
}
