"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useEffect, useRef, useState } from "react";
import { cleanAvatar, linkAvatar, pendingAvatars, rememberAvatar, type Avatar, type Profile } from "@/lib/avatar";
import { classifyUpload, uploadAsset } from "@/lib/upload-image";

type Props = {
  profile: Profile;
  assets: (Avatar & { original_name: string })[];
  onUpdated: (profile: Profile) => void;
  setBusy: (value: boolean) => void;
  blocked: boolean;
};

function client() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}

export default function AvatarManager({profile,assets,onUpdated,setBusy,blocked}: Props) {
  const form = useRef<HTMLFormElement>(null);
  const [file,setFile] = useState<File|null>(null);
  const [alt,setAlt] = useState("");
  const [status,setStatus] = useState("");
  const [pending,setPending] = useState<Avatar[]>([]);
  const current = assets.find(a => a.id === profile.avatar_asset_id);
  const waiting = !!profile.avatar_asset_id && !current;

  useEffect(() => {
    const timer = window.setTimeout(() => setPending(pendingAvatars()),0);
    return () => window.clearTimeout(timer);
  },[]);

  async function change(remove: boolean) {
    if (remove && !window.confirm("프로필 사진을 삭제할까요?")) return;
    setBusy(true);
    setStatus("저장 중…");
    try {
      const db = client();
      let next: Avatar | null = null;
      if (!remove) {
        if (!file || !file.size || file.size > 10485760) {
          setStatus("10MB 이하 이미지를 선택해 주세요.");
          return;
        }
        const ext = await classifyUpload(file);
        if (!ext || ext === "pdf") {
          setStatus("JPG, PNG 또는 WebP 이미지만 올릴 수 있습니다.");
          return;
        }
        const uploaded = await uploadAsset(db,null,file,file,alt,ext,rememberAvatar);
        if (typeof uploaded === "string") {
          setStatus(uploaded);
          return;
        }
        next = uploaded;
      }
      const result = await linkAvatar(db,profile,current,next);
      setStatus(result.message);
      if (result.profile) {
        onUpdated(result.profile);
        if (!remove) {
          setFile(null);
          setAlt("");
          form.current?.reset();
        }
      }
    } catch {
      setStatus("연결과 로그인 상태를 확인한 뒤 다시 시도해 주세요.");
    } finally {
      setPending(pendingAvatars());
      setBusy(false);
    }
  }

  async function retry() {
    setBusy(true);
    try {
      const db = client();
      const warnings = [];
      for (const asset of pending) warnings.push(await cleanAvatar(db,asset));
      setStatus(warnings.filter(Boolean).join(" ") || "이전 사진을 정리했습니다.");
    } finally {
      setPending(pendingAvatars());
      setBusy(false);
    }
  }

  return <div className="media-manager" data-dirty={!!file || !!alt}>
    <h3>프로필 사진</h3>
    {blocked && <p>사진을 변경하려면 먼저 소개를 저장해 주세요.</p>}
    {waiting && <p>현재 사진 정보를 불러오고 있습니다. 계속 표시되면 새로고침해 주세요.</p>}
    <fieldset disabled={blocked || waiting}>
      {current && <div className="editor-row">
        <span>{current.original_name}</span>
        <button type="button" onClick={() => change(true)}>사진 삭제</button>
      </div>}
      <p>올리기 전에 사진 속 개인정보와 위치 정보를 확인해 주세요.</p>
      <form ref={form} onSubmit={event => { event.preventDefault(); void change(false); }}>
        <label>사진 (JPG, PNG, WebP · 최대 10MB)
          <input type="file" accept="image/jpeg,image/png,image/webp" required onChange={event => setFile(event.target.files?.[0] ?? null)}/>
        </label>
        <label>이미지 설명 (선택)<input value={alt} onChange={event => setAlt(event.target.value)}/></label>
        <button>사진 저장</button>
      </form>
    </fieldset>
    <p role="status">{status}</p>
    {status.includes("다른 곳") && <button type="button" onClick={() => window.location.reload()}>최신 내용 불러오기</button>}
    {pending.length > 0 && <button type="button" onClick={retry}>사진 정리 재시도 ({pending.length})</button>}
  </div>;
}
