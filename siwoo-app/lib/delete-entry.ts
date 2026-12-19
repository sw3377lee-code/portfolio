import type { SupabaseClient } from "@supabase/supabase-js";

export type DeleteResult = {
  deleted: boolean;
  message: string;
  pendingPaths: string[];
};

export function saveCleanupPaths(paths: string[]): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem("portfolio-cleanup-paths") || "[]");
    const existing = Array.isArray(saved) ? saved.filter((path): path is string => typeof path === "string") : [];
    localStorage.setItem("portfolio-cleanup-paths", JSON.stringify(Array.from(new Set([...existing, ...paths]))));
    return true;
  } catch {
    return false;
  }
}

export async function deleteEntry(client: SupabaseClient, entry: {id:string; updated_at:string}): Promise<DeleteResult> {
  const attached = await client.from("portfolio_assets").select("object_path").eq("entry_id",entry.id);
  if (attached.error) return {deleted:false,message:"첨부파일 목록을 확인하지 못해 삭제하지 않았습니다.",pendingPaths:[]};
  const paths: string[] = (attached.data ?? []).map(asset => asset.object_path);
  const result = await client.from("portfolio_entries").delete().eq("id",entry.id).eq("updated_at",entry.updated_at).select("id");
  if (result.error) return {deleted:false,message:"항목을 삭제하지 못했습니다. 연결 상태와 관리자 권한을 확인해 주세요.",pendingPaths:[]};
  if (!result.data?.length) return {deleted:false,message:"다른 곳에서 수정되었거나 이미 삭제되었습니다. 새로고침 후 다시 확인해 주세요.",pendingPaths:[]};
  if (paths.length) {
    let failed = false;
    try {
      const cleanup = await client.storage.from("portfolio-media").remove(paths);
      failed = !!cleanup.error || (cleanup.data?.length ?? 0) < paths.length;
    } catch { failed = true; }
    if (failed) {
      const saved = saveCleanupPaths(paths);
      return {deleted:true,pendingPaths:paths,message:saved
        ? "항목은 삭제됐지만 첨부파일 정리에 실패했습니다. 파일 정리를 다시 시도해 주세요."
        : "항목은 삭제됐지만 첨부파일 정리에 실패했습니다. Storage에서 다음 경로를 정리해 주세요: " + paths.join(", ")};
    }
  }
  return {deleted:true,message:"항목과 첨부파일을 삭제했습니다.",pendingPaths:[]};
}

export function forgetCleanupPaths(paths: string[]): boolean {
  try {
    const saved = JSON.parse(localStorage.getItem("portfolio-cleanup-paths") || "[]");
    const remaining = Array.isArray(saved) ? saved.filter((path): path is string => typeof path === "string" && !paths.includes(path)) : [];
    localStorage.setItem("portfolio-cleanup-paths",JSON.stringify(remaining));
    return true;
  } catch { return false; }
}
