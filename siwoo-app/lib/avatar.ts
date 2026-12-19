import type { SupabaseClient } from "@supabase/supabase-js";

export type Profile = {
  site_title: string;
  headline: string;
  introduction: string;
  keywords: string[];
  updated_at: string;
  avatar_asset_id: string | null;
};
export type Avatar = { id: string; object_path: string };

const key = "portfolio-avatar-cleanup";
function isAvatar(value: Avatar) {
  return typeof value?.id === "string" && /^[a-f0-9-]{36}$/i.test(value.id)
    && typeof value.object_path === "string"
    && value.object_path.startsWith("assets/" + value.id + "/")
    && /^assets\/[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(value.object_path);
}

export function pendingAvatars(): Avatar[] {
  try {
    const list = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(list) ? list.filter(isAvatar) : [];
  } catch { return []; }
}

export function rememberAvatar(asset: Avatar, pending = true) {
  try {
    const list = pendingAvatars().filter(a => a.id !== asset.id);
    if (pending) list.push(asset);
    localStorage.setItem(key, JSON.stringify(list));
    return true;
  } catch { return false; }
}

// Each upload gets a new ID. Never relink an old ID, and check the profile
// again on every retry, including after a lost response.
export async function cleanAvatar(db: SupabaseClient, asset: Avatar): Promise<string> {
  if (!isAvatar(asset)) return " 사진 경로를 확인할 수 없어 정리를 중단했습니다.";
  try {
    const profile = await db.from("portfolio_profile").select("avatar_asset_id").eq("id",1).single();
    if (profile.error || !profile.data) throw new Error("profile unavailable");
    if (profile.data.avatar_asset_id === asset.id) {
      rememberAvatar(asset,false);
      return " 현재 사용 중인 사진은 유지했습니다.";
    }
    const row = await db.from("portfolio_assets").select("entry_id,object_path").eq("id",asset.id).maybeSingle();
    if (row.error) throw row.error;
    if (row.data) {
      if (row.data.entry_id !== null || row.data.object_path !== asset.object_path) {
        return " 첨부 정보가 달라 정리를 중단했습니다.";
      }
      const removed = await db.from("portfolio_assets").delete().eq("id",asset.id)
        .eq("object_path",asset.object_path).is("entry_id",null).select("id").single();
      if (removed.error || !removed.data) throw new Error("metadata delete failed");
    }
    const bucket = db.storage.from("portfolio-media");
    const result = await bucket.remove([asset.object_path]);
    if (result.error) throw result.error;
    if (!result.data?.length) {
      const exists = await bucket.exists(asset.object_path);
      if (exists.error || exists.data !== false) throw new Error("file removal unconfirmed");
    }
    rememberAvatar(asset,false);
    return "";
  } catch {
    return rememberAvatar(asset)
      ? " 사진 정리가 남았습니다. 아래에서 다시 시도해 주세요."
      : " 사진 정리 목록을 저장하지 못했습니다. 확인할 경로 " + asset.object_path;
  }
}

export async function linkAvatar(db: SupabaseClient, profile: Profile, current: Avatar | undefined, next: Avatar | null) {
  const id = next?.id ?? null;
  let updated: Profile | null = null;
  let conflict = false;
  try {
    const result = await db.from("portfolio_profile").update({avatar_asset_id:id})
      .eq("id",1).eq("updated_at",profile.updated_at).select().maybeSingle();
    if (!result.error) {
      updated = result.data;
      conflict = !updated;
    }
  } catch { /* Verify the committed state below. */ }
  if (!updated && !conflict) {
    try {
      const check = await db.from("portfolio_profile").select().eq("id",1).single();
      if (check.error || !check.data) throw new Error("profile unavailable");
      if (check.data.avatar_asset_id === id) updated = check.data;
      else if (check.data.updated_at !== profile.updated_at) conflict = true;
    } catch { /* No confirmed result. Keep both candidates. */ }
    if (!updated && !conflict) {
      const paths = [current,next].filter((a): a is Avatar => !!a)
        .filter(a => !rememberAvatar(a)).map(a => a.object_path);
      return {profile:null, message:"저장 여부를 확인하지 못했습니다. 새로고침 후 현재 사진을 확인하고 정리를 재시도해 주세요. " + paths.join(", ")};
    }
  }
  if (!updated) {
    const warning = next ? await cleanAvatar(db,next) : "";
    return {profile:null, message:"다른 곳에서 수정되었습니다. 최신 내용을 불러와 주세요." + warning};
  }
  const warning = current && current.id !== id ? await cleanAvatar(db,current) : "";
  return {profile:updated, message:(id ? "프로필 사진을 저장했습니다." : "프로필 사진을 삭제했습니다.") + warning};
}
