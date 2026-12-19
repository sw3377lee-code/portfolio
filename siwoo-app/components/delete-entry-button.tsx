"use client";
import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteEntry, forgetCleanupPaths } from "@/lib/delete-entry";

export default function DeleteEntryButton({entry}:{entry:{id:string;title:string;updated_at:string}}) {
  const router=useRouter();
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState("");
  const [pending,setPending]=useState<string[]>([]);
  const client=()=>createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);

  async function remove(){
    if(document.querySelector('[data-dirty="true"]')){setStatus("편집 중인 내용을 먼저 저장하거나 취소해 주세요.");return;}
    if(!window.confirm("“"+entry.title+"” 항목과 첨부파일을 모두 삭제할까요?"))return;
    setBusy(true);setStatus("삭제 중…");
    try {
      const result=await deleteEntry(client(),entry);
      setStatus(result.message);
      if(result.pendingPaths.length) setPending(result.pendingPaths);
      else if(result.deleted) router.refresh();
    } catch {setStatus("연결 오류가 발생했습니다. 새로고침해 삭제 여부를 확인해 주세요.");}
    finally {setBusy(false);}
  }

  async function retry(){
    setBusy(true);
    try {
      const result=await client().storage.from("portfolio-media").remove(pending);
      if(result.error){setStatus("첨부파일 정리에 실패했습니다. 다시 시도해 주세요.");return;}
      if(!forgetCleanupPaths(pending)){setStatus("파일은 정리됐지만 이 기기의 정리 목록을 갱신하지 못했습니다. 새로고침해 주세요.");return;}
      setPending([]);setStatus("첨부파일을 정리했습니다.");router.refresh();
    } catch {setStatus("첨부파일 정리에 실패했습니다. 다시 시도해 주세요.");}
    finally {setBusy(false);}
  }

  return <div className="card-delete">{pending.length
    ? <button type="button" disabled={busy} onClick={retry}>파일 정리 재시도</button>
    : <button type="button" disabled={busy} onClick={remove} aria-label={entry.title+" 삭제"}>삭제</button>}
    {status && <p role="status">{status}</p>}
  </div>;
}
