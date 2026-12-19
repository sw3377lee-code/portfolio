import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export async function classifyUpload(file: File): Promise<"jpg"|"png"|"webp"|"pdf"|null> {
  const bytes=new Uint8Array(await file.slice(0,16).arrayBuffer());
  if(file.type==="image/jpeg" && bytes[0]===255 && bytes[1]===216 && bytes[2]===255) return "jpg";
  if(file.type==="image/png" && [137,80,78,71,13,10,26,10].every((b,i)=>bytes[i]===b)) return "png";
  if(file.type==="image/webp" && String.fromCharCode(...bytes.slice(0,4))==="RIFF" && String.fromCharCode(...bytes.slice(8,12))==="WEBP") return "webp";
  if(file.type==="application/pdf" && String.fromCharCode(...bytes.slice(0,5))==="%PDF-") return "pdf";
  return null;
}
export async function validateImage(file: File): Promise<string | null> {
  if(file.size===0 || file.size>10*1024*1024) return "이미지는 10MB 이하여야 합니다.";
  const ext=await classifyUpload(file);
  return ext && ext!=="pdf" ? null : "JPG, PNG 또는 WebP 이미지만 올릴 수 있습니다.";
}
function recordCleanup(path: string) {
  try {
    const stored = JSON.parse(localStorage.getItem("portfolio-cleanup-paths") || "[]");
    const paths = Array.isArray(stored) ? stored.filter(item => typeof item === "string") : [];
    localStorage.setItem("portfolio-cleanup-paths",JSON.stringify(Array.from(new Set([...paths,path]))));
  } catch { /* The returned message also includes the path. */ }
}

async function cleanupAfterFailure(db: SupabaseClient, path: string, message: string): Promise<string> {
  try {
    const cleanup = await db.storage.from("portfolio-media").remove([path]);
    if (!cleanup.error && (cleanup.data?.length ?? 0) > 0) return message + " 업로드 파일을 정리했습니다.";
  } catch { /* Keep the path for a later retry. */ }
  recordCleanup(path);
  return message + " 파일 정리에 실패했습니다. Storage 경로: " + path;
}

export async function uploadAsset(
  db: SupabaseClient, entryId: string | null, file: File, payload: Blob, alt: string, ext: string,
  onUncertain?: (asset:{id:string;object_path:string}) => void,
): Promise<string | {id:string; object_path:string}> {
  const id = crypto.randomUUID();
  const path = "assets/" + id + "/" + crypto.randomUUID() + "." + ext;
  try {
    const upload = await db.storage.from("portfolio-media").upload(path,payload,{contentType:file.type,upsert:false});
    if (upload.error) return await cleanupAfterFailure(db,path,"파일을 올리지 못했습니다.");
  } catch {
    return await cleanupAfterFailure(db,path,"연결 오류로 파일을 올리지 못했습니다.");
  }

  try {
    const saved = await db.from("portfolio_assets").insert({id,entry_id:entryId,object_path:path,original_name:file.name,mime_type:file.type,size_bytes:payload.size,alt_text:alt.trim(),sort_order:0});
    if (!saved.error) return {id,object_path:path};
  } catch { /* Check whether the server committed before the connection failed. */ }

  try {
    const check = await db.from("portfolio_assets").select("id").eq("id",id).maybeSingle();
    if (check.error) throw check.error;
    if (check.data) return {id,object_path:path};
  } catch {
    onUncertain?.({id,object_path:path});
    return "파일 저장 여부를 확인하지 못했습니다. 중복 업로드 전에 새로고침해 확인해 주세요. Storage 경로: " + path;
  }
  return await cleanupAfterFailure(db,path,"첨부 정보를 저장하지 못했습니다.");
}

export async function uploadEntryAsset(
  db: SupabaseClient, entryId: string, file: File, payload: Blob, alt: string, ext: string,
): Promise<string | null> {
  const result = await uploadAsset(db,entryId,file,payload,alt,ext);
  return typeof result === "string" ? result : null;
}

export async function uploadEntryImage(entryId: string, file: File, alt: string): Promise<string | null> {
  const invalid = await validateImage(file);
  if (invalid) return invalid;
  const ext = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : "webp";
  const db = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
  return uploadEntryAsset(db,entryId,file,file,alt,ext);
}
