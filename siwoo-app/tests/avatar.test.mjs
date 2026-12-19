import test from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { linkAvatar, cleanAvatar, pendingAvatars } from "../lib/avatar.ts";

function avatar() {
  const id = crypto.randomUUID();
  return {id,object_path:"assets/"+id+"/"+crypto.randomUUID()+".png",entry_id:null};
}

function setup(t, failure) {
  const old = avatar(), next = avatar();
  const before = {avatar_asset_id:old.id,updated_at:"v1"};
  const rows = new Map([[old.id,old],[next.id,next]]);
  const removed = [];
  let profile = before;
  const store = new Map();
  const previous = Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    getItem:k=>store.get(k), setItem:(k,v)=>store.set(k,v)
  }});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,"localStorage",previous);else delete globalThis.localStorage;});
  const reply = (body,status=200)=>Response.json(body,{status});
  const fetch = async(input,opts={})=>{
    const url = new URL(input);
    const method = opts.method ?? "GET";
    if(url.pathname.endsWith("/portfolio_profile")){
      if(method==="PATCH"){
        assert.equal(url.searchParams.get("updated_at"),"eq.v1");
        if(failure==="conflict")return reply([]);
        profile = {...JSON.parse(opts.body),updated_at:"v2"};
        if(failure==="lost" || failure==="unavailable")throw Error("lost");
        return reply([profile]);
      }
      if(failure==="unavailable")return reply({message:"offline"},403);
      return reply(profile);
    }
    if(url.pathname.endsWith("/portfolio_assets")){
      const id=url.searchParams.get("id").slice(3);
      if(method==="GET")return reply(rows.has(id)?[rows.get(id)]:[]);
      if(method==="DELETE"){
        assert.equal(url.searchParams.get("entry_id"),"is.null");
        assert.equal(url.searchParams.get("object_path"),"eq."+rows.get(id).object_path);
        if(failure==="metadata")return reply({message:"denied"},403);
        rows.delete(id);
        return reply({id});
      }
    }
    if(url.pathname.endsWith("/portfolio-media") && method==="DELETE"){
      if(failure==="storage")return reply({message:"denied"},403);
      removed.push(...JSON.parse(opts.body).prefixes);
      return reply([{name:"ok"}]);
    }
    throw Error("unexpected request");
  };
  const db=createClient("https://test.supabase.co","test-key",{global:{fetch},auth:{persistSession:false,autoRefreshToken:false}});
  return {db,old,next,before,removed,rows,recover(){failure=null;}};
}

test("프로필 교체 응답이 유실돼도 현재 사진을 보존한다",async t=>{
  const {db,before,old,next,removed,rows}=setup(t,"lost");
  const result=await linkAvatar(db,before,old,next);
  assert.equal(result.profile?.avatar_asset_id,next.id);
  assert.deepEqual(removed,[old.object_path]);
  assert.ok(rows.has(next.id));
});

test("저장 결과를 모르면 두 사진을 보관하고 재확인 후 이전 사진만 정리한다",async t=>{
  const {db,before,old,next,removed,recover}=setup(t,"unavailable");
  const result=await linkAvatar(db,before,old,next);
  assert.equal(result.profile,null);
  assert.deepEqual(removed,[]);
  assert.equal(pendingAvatars().length,2);
  recover();
  for(const item of pendingAvatars())await cleanAvatar(db,item);
  assert.deepEqual(removed,[old.object_path]);
  assert.deepEqual(pendingAvatars(),[]);
});

test("수정 충돌이면 연결되지 않은 새 사진만 정리한다",async t=>{
  const {db,before,old,next,removed}=setup(t,"conflict");
  const result=await linkAvatar(db,before,old,next);
  assert.equal(result.profile,null);
  assert.deepEqual(removed,[next.object_path]);
});

for(const failure of ["metadata","storage"])test("사진 삭제 후 정리 재시도 "+failure,async t=>{
  const {db,before,old,removed,recover,rows}=setup(t,failure);
  const result=await linkAvatar(db,before,old,null);
  assert.equal(result.profile?.avatar_asset_id,null);
  assert.deepEqual(removed,[]);
  assert.equal(rows.has(old.id),failure==="metadata");
  assert.equal(pendingAvatars().length,1);
  recover();
  assert.equal(await cleanAvatar(db,old),"");
  assert.deepEqual(removed,[old.object_path]);
  assert.deepEqual(pendingAvatars(),[]);
});
