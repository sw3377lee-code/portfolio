import EntryDetails from "@/components/entry-details";
import Link from "next/link";
import SignedImage from "@/components/signed-image";
import { notFound } from "next/navigation";
import { createClient } from "@/src/lib/supabase/server";
export const dynamic = "force-dynamic";
export default async function Work({ params }: { params:Promise<{id:string}> }) {
  const {id} = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const db = await createClient();
  const {data,error} = await db.from("portfolio_entries").select("section,title,subtitle,description,organization,result,start_date,end_date,hours,year,tags,external_url").eq("id",id).eq("section","work").eq("is_published",true).maybeSingle();
  if (error) throw new Error("작품을 불러오지 못했어요.");
  if (!data) notFound();
  const assetsResult=await db.from("portfolio_assets").select("id,mime_type,alt_text,original_name").eq("entry_id",id).order("sort_order").order("created_at").order("id");
  if(assetsResult.error) throw new Error("첨부파일을 불러오지 못했어요.");
  const assets = assetsResult.data ?? [];
  return <main className="auth-wrap">
    <Link href="/#work">← 작품 목록</Link>
    <article className="auth-card">
      <span className="eyebrow">MY WORKS</span>
      <h1>{data.title}</h1>
      {data.year != null && <p>{data.year}</p>}
      <EntryDetails entry={data} assets={assets}/>
      {assets.filter(asset => asset.mime_type.startsWith("image/")).map(asset =>
        <div className="detail-image" key={asset.id}>
          <SignedImage id={asset.id} alt={asset.alt_text.trim() || data.title+" 이미지"}/>
        </div>
      )}
    </article>
  </main>;
}
