import test from "node:test";
import assert from "node:assert/strict";
import { deleteEntry } from "../lib/delete-entry.ts";

function makeClient({assets=[], assetError=null, deleteRows=[{id:"entry"}], deleteError=null, cleanupError=null}={}) {
  const calls=[];
  return {
    calls,
    from(table) {
      if (table==="portfolio_assets") return {select(){return {async eq(){return {data:assets,error:assetError};}};}};
      return {delete(){calls.push("delete");return {eq(){return {eq(){return {async select(){return {data:deleteRows,error:deleteError};}};}};}};}};
    },
    storage:{from(){return {async remove(paths){calls.push(["cleanup",paths]);return {data:cleanupError?null:paths.map(name=>({name})),error:cleanupError};}};}},
  };
}
const entry={id:"entry",updated_at:"2026-01-01"};
test("파일 목록 조회 실패 시 항목을 삭제하지 않는다",async()=>{
  const client=makeClient({assetError:{message:"failed"}});
  const result=await deleteEntry(client,entry);
  assert.equal(result.deleted,false);
  assert.deepEqual(client.calls,[]);
});
test("수정 충돌 시 첨부파일을 삭제하지 않는다",async()=>{
  const client=makeClient({assets:[{object_path:"assets/a"}],deleteRows:[]});
  const result=await deleteEntry(client,entry);
  assert.equal(result.deleted,false);
  assert.deepEqual(client.calls,["delete"]);
});
test("항목 삭제 후 첨부파일을 정리한다",async()=>{
  const client=makeClient({assets:[{object_path:"assets/a"}]});
  const result=await deleteEntry(client,entry);
  assert.equal(result.deleted,true);
  assert.deepEqual(result.pendingPaths,[]);
  assert.deepEqual(client.calls,["delete",["cleanup",["assets/a"]]]);
});
test("파일 정리 실패 시 경로를 재시도 목록에 보관한다",async()=>{
  const state=new Map();
  globalThis.localStorage={getItem:key=>state.get(key)??null,setItem:(key,value)=>state.set(key,value)};
  try {
    const client=makeClient({assets:[{object_path:"assets/a"}],cleanupError:{message:"failed"}});
    const result=await deleteEntry(client,entry);
    assert.equal(result.deleted,true);
    assert.deepEqual(result.pendingPaths,["assets/a"]);
    assert.deepEqual(JSON.parse(state.get("portfolio-cleanup-paths")),["assets/a"]);
  } finally {delete globalThis.localStorage;}
});
