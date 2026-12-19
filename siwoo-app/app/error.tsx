"use client";
export default function ErrorPage({reset}:{error:Error;reset:()=>void}) {
  return <main className="error"><h1>내용을 불러오지 못했어요</h1><p>연결을 확인하고 다시 시도해 주세요.</p><button type="button" onClick={reset}>다시 시도</button></main>;
}
