import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { classifyUpload, uploadEntryAsset, validateImage } from "../lib/upload-image.ts";

const image = new File([new Uint8Array([137,80,78,71,13,10,26,10,0])],"award.png",{type:"image/png"});
function setup(mode) {
  const calls=[];
  let inserted=null;
  const fetch=async (input,options={})=>{
    const url=new URL(typeof input==="string"?input:input.url);
    const method=options.method??"GET";
    calls.push({method,path:url.pathname});
    const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{"content-type":"application/json"}});
    if(url.pathname.startsWith("/storage/v1/object/")&&method==="POST"){
      if(mode==="upload-fails")return reply({message:"upload failed"},500);
      return reply({Key:"uploaded"},200);
    }
    if(url.pathname==="/rest/v1/portfolio_assets"&&method==="POST"){
      inserted=JSON.parse(options.body);
      if(mode==="metadata-fails"||mode==="cleanup-fails"||mode==="cleanup-empty"||mode==="ambiguous")return reply({message:"save failed",code:"XX000"},500);
      if(mode==="committed")throw new Error("network response lost");
      return reply(null,201);
    }
    if(url.pathname==="/rest/v1/portfolio_assets"&&method==="GET"){
      if(mode==="ambiguous")return reply({message:"lookup unavailable",code:"XX000"},500);
      return reply(mode==="committed"?[inserted]:[]);
    }
    if(url.pathname==="/storage/v1/object/portfolio-media"&&method==="DELETE"){
      if(mode==="cleanup-fails"||mode==="upload-fails")return reply({message:"cleanup failed"},500);
      return reply(mode==="cleanup-empty"?[]:[{name:"removed"}]);
    }
    throw new Error("unexpected "+method+" "+url.pathname);
  };
  const client=createClient("https://example.supabase.co","test-publishable-key",{global:{fetch},auth:{persistSession:false,autoRefreshToken:false}});
  return {client,calls};
}
test("파일 시그니처를 검증하고 이미지 설명 없이도 업로드할 수 있다",async()=>{
  assert.equal(await validateImage(image),null);
  const invalid=new File(["not an image"],"fake.png",{type:"image/png"});
  assert.match(await validateImage(invalid),/JPG/);
  const {client,calls}=setup("success");
  assert.equal(await uploadEntryAsset(client,"entry",image,image,"","png"),null);
  assert.deepEqual(calls.map(c=>c.method),["POST","POST"]);
});
test("첨부 이미지와 PDF의 MIME 및 파일 서명을 함께 확인한다",async()=>{
  const pdf=new File(["%PDF-1.7"],"sample.pdf",{type:"application/pdf"});
  const fake=new File(["not a pdf"],"fake.pdf",{type:"application/pdf"});
  assert.equal(await classifyUpload(pdf),"pdf");
  assert.equal(await classifyUpload(fake),null);
  assert.match(await validateImage(pdf),/JPG/);
  const jpeg=new File([new Uint8Array([255,216,255,0])],"sample.jpg",{type:"image/jpeg"});
  assert.equal(await classifyUpload(jpeg),"jpg");
});
test("메타데이터 저장 실패와 미저장을 확인하면 파일을 정리한다",async()=>{
  const {client,calls}=setup("metadata-fails");
  const result=await uploadEntryAsset(client,"entry",image,image,"","png");
  assert.match(result,/정리했습니다/);
  assert.deepEqual(calls.map(c=>c.method),["POST","POST","GET","DELETE"]);
});
test("응답 유실 후 메타데이터가 있으면 저장된 파일을 삭제하지 않는다",async()=>{
  const {client,calls}=setup("committed");
  assert.equal(await uploadEntryAsset(client,"entry",image,image,"","png"),null);
  assert.deepEqual(calls.map(c=>c.method),["POST","POST","GET"]);
});
test("저장 여부를 확인할 수 없으면 파일을 삭제하지 않는다",async()=>{
  const {client,calls}=setup("ambiguous");
  assert.match(await uploadEntryAsset(client,"entry",image,image,"","png"),/저장 여부를 확인하지 못했습니다/);
  assert.deepEqual(calls.map(c=>c.method),["POST","POST","GET"]);
});
test("업로드 또는 정리 실패 시 경로를 재시도 목록에 보관한다",async()=>{
  for(const mode of ["cleanup-fails","cleanup-empty","upload-fails"]){
    const store=new Map();
    globalThis.localStorage={getItem:key=>store.get(key)??null,setItem:(key,value)=>store.set(key,value)};
    try {
      const {client,calls}=setup(mode);
      const result=await uploadEntryAsset(client,"entry",image,image,"","png");
      assert.match(result,/파일 정리에 실패/);
      const pending=JSON.parse(store.get("portfolio-cleanup-paths"));
      assert.equal(pending.length,1);
      assert.match(pending[0],/^assets\//);
      assert.equal(calls.at(-1).method,"DELETE");
    } finally {delete globalThis.localStorage;}
  }
});
