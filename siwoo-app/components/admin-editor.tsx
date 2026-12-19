"use client";
import { createBrowserClient } from "@supabase/ssr";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import MediaManager from "./media-manager";
import AvatarManager from "./avatar-manager";
import { uploadEntryImage, validateImage } from "@/lib/upload-image";
import { deleteEntry } from "@/lib/delete-entry";

type Asset = {id:string; entry_id:string|null; object_path:string; original_name:string; mime_type:string; alt_text:string};
type Profile = { site_title:string; headline:string; introduction:string; keywords:string[]; updated_at:string; avatar_asset_id:string|null };
type Entry = { id:string; section:string; title:string; description:string|null; subtitle:string|null; organization:string|null; result:string|null; start_date:string|null; end_date:string|null; hours:number|null; tags:string[]; external_url:string|null; year:number|null; is_published:boolean; updated_at:string };
const names:Record<string,string> = {award:"수상 경력",work:"작품",interest:"관심사 · 취미",skill:"보유 기술",certificate:"자격증",club:"동아리",volunteer:"봉사활동"};
const db = () => createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);

function message(error:{message:string}|null) {
  return error?.message.includes("JWT") ? "세션이 만료되었습니다. 다시 로그인한 뒤 저장해 주세요." : "저장하지 못했습니다. 연결 상태와 권한을 확인해 주세요.";
}
export default function AdminEditor({profile,entries,assets,scope}:{profile:Profile;entries:Entry[];assets:Asset[];scope:string}) {
  const router=useRouter();
  const editor=useRef<HTMLFieldSetElement>(null);
  const mediaDirty=()=>!!editor.current?.querySelector('.media-manager[data-dirty="true"]');
  const discard=()=>!(dirty||mediaDirty())||window.confirm("저장하지 않은 변경사항을 버릴까요?");
  const [p,setP]=useState(profile);
  const [savedProfile,setSavedProfile]=useState(profile);
  const [pstatus,setPstatus]=useState("");
  const [saving,setSaving]=useState(false);
  const [section,setSection]=useState(scope==="profile"?"award":scope);
  const [title,setTitle]=useState("");
  const [description,setDescription]=useState("");
  const [year,setYear]=useState("");
  const [published,setPublished]=useState(false);
  const [extra,setExtra]=useState({subtitle:"",organization:"",result:"",start_date:"",end_date:"",hours:"",tags:"",external_url:""});
  const [editing,setEditing]=useState<Entry|null>(null);
  const [newImage,setNewImage]=useState<File|null>(null);
  const [imageAlt,setImageAlt]=useState("");
  const [fileInputKey,setFileInputKey]=useState(0);
  const [status,setStatus]=useState("");
  const [pendingCleanup,setPendingCleanup]=useState<string[]>([]);
  const [dirty,setDirty]=useState(false);

  useEffect(()=>{
    const timer=window.setTimeout(()=>{
      try { const stored=JSON.parse(localStorage.getItem("portfolio-cleanup-paths")||"[]"); if(Array.isArray(stored)) setPendingCleanup(stored.filter((path):path is string=>typeof path==="string")); }
      catch { /* A cleanup warning includes the paths if local storage is unavailable. */ }
    },0);
    return()=>window.clearTimeout(timer);
  },[]);
  function saveCleanup(paths:string[]) {
    setPendingCleanup(paths);
    try { localStorage.setItem("portfolio-cleanup-paths",JSON.stringify(paths));return true; }
    catch { return false; }
  }
  async function retryCleanup(path:string) {
    setSaving(true);
    try {
      const result=await db().storage.from("portfolio-media").remove([path]);
      if(result.error){setStatus("파일 정리에 실패했습니다. 다시 시도해 주세요.");return;}
      const remaining=pendingCleanup.filter(item=>item!==path);
      if(!saveCleanup(remaining)){setStatus("파일은 정리됐지만 이 기기의 정리 목록을 갱신하지 못했습니다.");return;}
      setStatus("첨부파일을 정리했습니다.");
    } catch {setStatus("파일 정리에 실패했습니다. 다시 시도해 주세요.");}
    finally {setSaving(false);}
  }
  const profileDirty=JSON.stringify(p)!==JSON.stringify(savedProfile);

  async function saveProfile(e:React.FormEvent) {
    e.preventDefault(); setSaving(true); setPstatus("저장 중…");
    const result=await db().from("portfolio_profile").update({site_title:p.site_title.trim(),headline:p.headline.trim(),introduction:p.introduction.trim(),keywords:p.keywords.map(k=>k.trim()).filter(Boolean)}).eq("id",1).eq("updated_at",p.updated_at).select().maybeSingle();
    setSaving(false);
    if(result.error){setPstatus(message(result.error));return;}
    if(!result.data){setPstatus("다른 곳에서 수정되었습니다. 최신 내용을 불러온 뒤 다시 수정해 주세요.");return;}
    setP(result.data);setSavedProfile(result.data);setPstatus("저장되었습니다.");router.refresh();
  }
  function reset(){setNewImage(null);setImageAlt("");setFileInputKey(k=>k+1);setEditing(null);setTitle("");setDescription("");setYear("");setPublished(false);setExtra({subtitle:"",organization:"",result:"",start_date:"",end_date:"",hours:"",tags:"",external_url:""});setDirty(false);setStatus("");}
  function open(entry:Entry){if(!discard())return;setNewImage(null);setImageAlt("");setFileInputKey(k=>k+1);setEditing(entry);setSection(entry.section);setTitle(entry.title);setDescription(entry.description??"");setYear(entry.year?.toString()??"");setPublished(entry.is_published);setExtra({subtitle:entry.subtitle??"",organization:entry.organization??"",result:entry.result??"",start_date:entry.start_date??"",end_date:entry.end_date??"",hours:entry.hours?.toString()??"",tags:entry.tags.join(", "),external_url:entry.external_url??""});setDirty(false);setStatus("");editor.current?.querySelector<HTMLInputElement>('input[name="entry-title"]')?.focus();editor.current?.closest("dialog")?.scrollTo(0,0);}
  async function saveEntry(e:React.FormEvent) {
    e.preventDefault();
    if(mediaDirty()){setStatus("먼저 첨부파일을 올리거나 파일 선택을 취소해 주세요.");return;}
    if(!title.trim()){setStatus("제목을 입력해 주세요.");return;}
    const yearNumber=year ? Number(year) : null;
    if(section!=="skill" && yearNumber!==null && (!Number.isInteger(yearNumber)||yearNumber<1||yearNumber>9999)){setStatus("연도는 1부터 9999까지 입력해 주세요.");return;}
    setSaving(true);
    if(newImage) {
      try { const invalid=await validateImage(newImage);if(invalid){setSaving(false);setStatus(invalid);return;} }
      catch { setSaving(false);setStatus("이미지 파일을 읽지 못했습니다. 다시 선택해 주세요.");return; }
    }
    setStatus("저장 중…");
    if(section!=="skill" && extra.external_url && !/^https?:\/\//i.test(extra.external_url.trim())){setSaving(false);setStatus("외부 링크는 http 또는 https 주소만 입력해 주세요.");return;}
    if(section!=="skill" && extra.hours && (!Number.isFinite(Number(extra.hours))||Number(extra.hours)<0)){setSaving(false);setStatus("활동 시간은 0 이상의 숫자로 입력해 주세요.");return;}
    if(section!=="skill" && extra.start_date && extra.end_date && extra.end_date<extra.start_date){setSaving(false);setStatus("종료일은 시작일보다 빠를 수 없습니다.");return;}
    const common={section,title:title.trim(),description:description.trim()||null,is_published:published,tags:extra.tags.split(",").map(tag=>tag.trim()).filter(Boolean)};
    const values=section==="skill"?common:{...common,year:yearNumber,subtitle:extra.subtitle.trim()||null,organization:extra.organization.trim()||null,result:extra.result.trim()||null,start_date:extra.start_date||null,end_date:extra.end_date||null,hours:extra.hours?Number(extra.hours):null,external_url:extra.external_url.trim()||null};
    const client=db();
    let result;
    if(editing) result=await client.from("portfolio_entries").update(values).eq("id",editing.id).eq("updated_at",editing.updated_at).select().maybeSingle();
    else {
      const last=await client.from("portfolio_entries").select("sort_order").eq("section",section).order("sort_order",{ascending:false}).limit(1);
      if(last.error){setSaving(false);setStatus(message(last.error));return;}
      const order=Math.min((last.data?.[0]?.sort_order??-1)+1,2147483647);
      result=await client.from("portfolio_entries").insert({...values,sort_order:order}).select().single();
    }
    if(result.error){setSaving(false);setStatus(message(result.error));return;}
    if(!result.data){setSaving(false);setStatus("다른 곳에서 수정되었습니다. 최신 내용을 불러온 뒤 다시 수정해 주세요.");return;}
    if(newImage){
      setEditing(result.data);
      setStatus("항목 저장 완료. 이미지 업로드 중…");
      try {
        const error=await uploadEntryImage(result.data.id,newImage,imageAlt);
        if(error){setSaving(false);setDirty(true);setStatus("항목은 저장되었지만 "+error+(error.includes("저장 여부를 확인하지 못했습니다")?"":" 저장을 다시 눌러 이미지 업로드를 재시도해 주세요."));router.refresh();return;}
      } catch {
        setSaving(false);setDirty(true);setStatus("항목은 저장되었지만 이미지를 올리지 못했습니다. 다시 저장해 주세요.");router.refresh();return;
      }
    }
    setSaving(false);reset();setStatus("저장되었습니다.");router.refresh();
  }
  async function move(entry:Entry, direction:number){
    const group=entries.filter(item=>item.section===entry.section);
    const index=group.findIndex(item=>item.id===entry.id);
    const target=index+direction;
    if(target<0||target>=group.length)return;
    const ids=group.map(item=>item.id);
    [ids[index],ids[target]]=[ids[target],ids[index]];
    setSaving(true);setStatus("순서 저장 중…");
    const result=await db().rpc("portfolio_reorder",{p_section:entry.section,p_ids:ids});
    setSaving(false);
    if(result.error){setStatus("순서를 저장하지 못했습니다. 최신 내용을 불러온 뒤 다시 시도해 주세요.");return;}
    setStatus("순서를 저장했습니다.");router.refresh();
  }
  async function remove(entry:Entry){
    if(!window.confirm('“'+entry.title+'” 항목과 첨부파일을 모두 삭제할까요?'))return;
    if(editing?.id===entry.id && (dirty||mediaDirty()) && !window.confirm("편집 중인 변경사항도 사라집니다. 삭제할까요?"))return;
    setSaving(true);setStatus("삭제 중…");
    try {
      const result=await deleteEntry(db(),entry);
      if(result.deleted && editing?.id===entry.id)reset();
      if(result.pendingPaths.length){
        try { const stored=JSON.parse(localStorage.getItem("portfolio-cleanup-paths")||"[]");if(Array.isArray(stored))setPendingCleanup(stored.filter((path):path is string=>typeof path==="string")); }
        catch {setPendingCleanup(result.pendingPaths);}
      }
      setStatus(result.message);
      if(result.deleted)router.refresh();
    } catch {setStatus("연결 오류가 발생했습니다. 새로고침해 삭제 여부를 확인해 주세요.");}
    finally {setSaving(false);}
  }
  return <fieldset ref={editor} className="editor" disabled={saving} aria-busy={saving} data-dirty={dirty||profileDirty}>
    {scope==="profile" && <section className="auth-card"><h2>소개 수정</h2><form onSubmit={saveProfile}>
      <label>사이트명<input required value={p.site_title} onChange={e=>setP({...p,site_title:e.target.value})}/></label>
      <label>메인 문구<input required value={p.headline} onChange={e=>setP({...p,headline:e.target.value})}/></label>
      <label>자기소개<textarea required value={p.introduction} onChange={e=>setP({...p,introduction:e.target.value})}/></label>
      <label>키워드 (한 줄에 하나씩)<textarea value={p.keywords.join("\n")} onChange={e=>setP({...p,keywords:e.target.value.split("\n")})}/></label>
      <button disabled={saving}>소개 저장</button><p role="status">{pstatus}</p>{pstatus.includes("다른 곳") && <button type="button" onClick={()=>window.location.reload()}>최신 내용 불러오기</button>}{pstatus.includes("세션") && <a href="/login">다시 로그인</a>}
    </form><AvatarManager blocked={profileDirty} setBusy={setSaving} profile={p} assets={assets} onUpdated={value=>{setP(value);setSavedProfile(value);router.refresh()}}/></section>}
    {scope!=="profile" && <section className="auth-card" id={"entry-editor-"+scope}><h2>{editing?"항목 수정":"항목 추가"}</h2><form onSubmit={saveEntry}>
      <label>영역<select value={section} disabled={!!editing} onChange={e=>{setSection(e.target.value);setDirty(true)}}>{Object.entries(names).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
      <label>제목<input name="entry-title" required value={title} onChange={e=>{setTitle(e.target.value);setDirty(true)}}/></label>
      <label>설명<textarea value={description} onChange={e=>{setDescription(e.target.value);setDirty(true)}}/></label>
      {section!=="skill" && <><label>부제<input value={extra.subtitle} onChange={e=>{setExtra({...extra,subtitle:e.target.value});setDirty(true)}}/></label>
      <label>기관<input value={extra.organization} onChange={e=>{setExtra({...extra,organization:e.target.value});setDirty(true)}}/></label>
      <label>결과<input value={extra.result} onChange={e=>{setExtra({...extra,result:e.target.value});setDirty(true)}}/></label>
      <label>시작일<input type="date" value={extra.start_date} onChange={e=>{setExtra({...extra,start_date:e.target.value});setDirty(true)}}/></label>
      <label>종료일<input type="date" value={extra.end_date} onChange={e=>{setExtra({...extra,end_date:e.target.value});setDirty(true)}}/></label>
      <label>활동 시간<input type="number" min="0" step="any" value={extra.hours} onChange={e=>{setExtra({...extra,hours:e.target.value});setDirty(true)}}/></label>
      </>}
      <label>태그 (쉼표로 구분)<input value={extra.tags} onChange={e=>{setExtra({...extra,tags:e.target.value});setDirty(true)}}/></label>
      {section!=="skill" && <><label>외부 링크<input type="url" value={extra.external_url} onChange={e=>{setExtra({...extra,external_url:e.target.value});setDirty(true)}}/></label>
      <label>연도<input type="number" min="1" max="9999" value={year} onChange={e=>{setYear(e.target.value);setDirty(true)}}/></label>
      </>}
      {(!editing || newImage) && <><label>이미지 (선택)<input key={fileInputKey} type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{setNewImage(e.target.files?.[0]??null);setDirty(true)}}/></label><label>이미지 설명 (선택)<input value={imageAlt} onChange={e=>{setImageAlt(e.target.value);setDirty(true)}} placeholder="예: 대회 상장 사진"/></label><p>이미지는 JPG, PNG, WebP로 10MB까지 올릴 수 있습니다. 상장의 개인정보는 미리 가려 주세요.</p></>}
      <label className="check"><input type="checkbox" checked={published} onChange={e=>{setPublished(e.target.checked);setDirty(true)}}/> 공개하기</label>
      <div><button disabled={saving}>저장</button> <button type="button" disabled={saving} onClick={()=>{if(discard())reset()}}>취소</button></div><p role="status">{status}</p>{status.includes("다른 곳") && <button type="button" onClick={()=>window.location.reload()}>최신 내용 불러오기</button>}{status.includes("세션") && <a href="/login">다시 로그인</a>}
    </form>{editing && <MediaManager key={editing.id} setBusy={setSaving} entryId={editing.id} assets={assets} onChange={()=>router.refresh()}/>}</section>}
    {Object.entries(names).filter(([key])=>key===scope).map(([key,label])=><section className="auth-card" key={key}><h2>{label}</h2><p role="status">{status}</p>{pendingCleanup.length>0 && <div><p>정리하지 못한 첨부파일이 있습니다.</p>{pendingCleanup.map(path=><button key={path} type="button" disabled={saving} onClick={()=>retryCleanup(path)}>파일 정리 재시도</button>)}</div>}{entries.filter(e=>e.section===key).map(entry=><div className="editor-row" key={entry.id}><span>{entry.title} · {entry.is_published?"공개":"비공개"}</span><div><button disabled={saving} aria-label={entry.title+" 위로 이동"} onClick={()=>move(entry,-1)}>위로</button> <button disabled={saving} aria-label={entry.title+" 아래로 이동"} onClick={()=>move(entry,1)}>아래로</button> <button disabled={saving} onClick={()=>open(entry)}>수정</button> <button disabled={saving} onClick={()=>remove(entry)}>삭제</button></div></div>)}</section>)}
  </fieldset>;
}
