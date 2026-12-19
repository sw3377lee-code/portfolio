import { createClient } from "@/src/lib/supabase/server";
import { NextResponse } from "next/server";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) {
  const {id}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
  const db=await createClient();
  const {data,error}=await db.from("portfolio_assets").select("object_path").eq("id",id).maybeSingle();
  if(error||!data) return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
  const signed=await db.storage.from("portfolio-media").createSignedUrl(data.object_path,120);
  if(signed.error||!signed.data) return new Response(null,{status:404,headers:{"Cache-Control":"private, no-store"}});
  const response=NextResponse.redirect(signed.data.signedUrl,302);
  response.headers.set("Cache-Control","private, no-store");
  response.headers.set("Referrer-Policy","no-referrer");
  return response;
}
