"use client";
import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useState } from "react";
import { saveCleanupPaths } from "@/lib/delete-entry";
import { classifyUpload, uploadEntryAsset } from "@/lib/upload-image";
type Asset={id:string; entry_id:string|null; object_path:string; original_name:string; mime_type:string; alt_text:string};
function client(){return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);}
export default function MediaManager({entryId,assets,onChange,setBusy}:{setBusy:(busy:boolean)=>void;entryId:string;assets:Asset[];onChange:()=>void}) {
  const [file,setFile]=useState<File|null>(null);
  const [alt,setAlt]=useState("");

  const [strip,setStrip]=useState(false);
  const [status,setStatus]=useState("");
  const [pending,setPending]=useState<string[]>([]);
  const cleanupKey="portfolio-cleanup-paths";
  useEffect(()=>{const timer=window.setTimeout(()=>{try{const value=JSON.parse(localStorage.getItem(cleanupKey)||"[]");if(Array.isArray(value))setPending(value.filter(item=>typeof item==="string"));}catch{}},0);return()=>window.clearTimeout(timer);},[]);
  function remember(paths:string[]){setPending(paths);try{localStorage.setItem(cleanupKey,JSON.stringify(paths));}catch{setStatus("정리 경로를 이 기기에 저장할 수 없습니다. Storage에서 직접 정리해 주세요.");}}
  async function retryCleanup(path:string){
    setBusy(true);const result=await client().storage.from("portfolio-media").remove([path]);setBusy(false);
    if(result.error){setStatus("파일 정리를 다시 시도하지 못했습니다.");return;}
    remember(pending.filter(item=>item!==path));setStatus("남은 파일을 정리했습니다.");
  }
  async function upload(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault(); const form=e.currentTarget;
    if(!file)return;
    if(file.size===0||file.size>10*1024*1024){setStatus("파일 크기는 10MB 이하여야 합니다.");return;}
    setBusy(true);
    const ext=await classifyUpload(file).catch(()=>null);
    if(!ext){setBusy(false);setStatus("JPG, PNG, WebP 이미지 또는 PDF 파일만 올릴 수 있습니다.");return;}

    setStatus("업로드 중…");
    let payload:Blob=file;
    if(strip && file.type.startsWith("image/")){
      try {
        const bitmap=await createImageBitmap(file);
        const canvas=document.createElement("canvas");canvas.width=bitmap.width;canvas.height=bitmap.height;
        const context=canvas.getContext("2d");if(!context)throw new Error("canvas unavailable");
        context.drawImage(bitmap,0,0);bitmap.close();
        const cleaned=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,file.type,0.95));
        if(!cleaned||cleaned.type!==file.type||cleaned.size>10*1024*1024)throw new Error("conversion failed");
        payload=cleaned;
      } catch {setBusy(false);setStatus("이미지 메타데이터를 제거하지 못했습니다. 다른 이미지로 시도해 주세요.");return;}
    }
    try {
      const error=await uploadEntryAsset(client(),entryId,file,payload,alt,ext);
      if(error){
        setBusy(false);setStatus(error);
        try { const paths=JSON.parse(localStorage.getItem(cleanupKey)||"[]");if(Array.isArray(paths))setPending(paths.filter((path):path is string=>typeof path==="string")); } catch {}
        return;
      }
    } catch {setBusy(false);setStatus("업로드 중 오류가 발생했습니다. 연결을 확인해 주세요.");return;}
    form.reset();setStrip(false);setFile(null);setAlt("");setBusy(false);setStatus("파일을 저장했습니다.");onChange();
  }
  async function remove(asset:Asset){
    if(!confirm("첨부파일 “"+asset.original_name+"”을 삭제할까요?"))return;
    setBusy(true);
    const db=client();
    try {
      const meta=await db.from("portfolio_assets").delete().eq("entry_id",entryId)
        .eq("id",asset.id).eq("object_path",asset.object_path).select("id").single();
      if(meta.error || !meta.data){setStatus("첨부 정보를 삭제하지 못했습니다. 새로고침 후 확인해 주세요.");return;}
      const deleted=await db.storage.from("portfolio-media").remove([asset.object_path]).catch(()=>null);
      if(!deleted || deleted.error || !deleted.data?.length){
        const saved=saveCleanupPaths([asset.object_path]);
        if(saved)setPending(JSON.parse(localStorage.getItem(cleanupKey)||"[]"));
        setStatus(saved?"첨부 정보는 삭제했습니다. 파일 정리를 재시도해 주세요.":"Storage에서 정리할 경로 "+asset.object_path);
      }else setStatus("파일을 삭제했습니다.");
      onChange();
    }catch{setStatus("연결 상태를 확인하고 새로고침해 주세요.");}
    finally{setBusy(false);}
  }
  return <div className="media-manager" data-dirty={!!file||!!alt}><h3>첨부파일</h3><p>이미지나 PDF를 10MB 이하로 올려 주세요. 증명서의 개인정보는 미리 가려 주세요.</p>{assets.filter(a=>a.entry_id===entryId).map(a=><div className="editor-row" key={a.id}><a href={"/api/media/"+a.id} target="_blank" rel="noopener noreferrer">{a.original_name}</a><button type="button" onClick={()=>remove(a)}>{a.mime_type.startsWith("image/")?"이미지 삭제":"파일 삭제"}</button></div>)}<form onSubmit={upload}><label>파일<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" required onChange={e=>setFile(e.target.files?.[0]??null)}/></label><label>이미지 설명 (선택)<input value={alt} onChange={e=>setAlt(e.target.value)} placeholder="이미지에 담긴 내용"/></label><label className="check"><input type="checkbox" checked={strip} onChange={e=>setStrip(e.target.checked)}/> 이미지 메타데이터 제거 (다시 인코딩)</label><button>파일 올리기</button><button type="reset" onClick={()=>{setFile(null);setAlt("");setStrip(false);}}>선택 취소</button></form><p role="status">{status}</p>{pending.length>0 && <div><p>정리하지 못한 파일이 있습니다. 이 기기에서 다시 시도할 수 있습니다.</p>{pending.map(path=><button key={path} type="button" onClick={()=>retryCleanup(path)}>파일 정리 재시도</button>)}</div>}</div>;
}
