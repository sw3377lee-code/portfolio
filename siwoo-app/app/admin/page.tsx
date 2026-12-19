import { redirect } from "next/navigation";
import { createClient } from "@/src/lib/supabase/server";
export default async function Admin() {
  const db=await createClient();
  const {data}=await db.auth.getClaims();
  if(!data?.claims?.sub)redirect("/login");
  const admin=await db.from("portfolio_admins").select("user_id").eq("user_id",data.claims.sub).maybeSingle();
  if(admin.error||!admin.data)redirect("/login?error=admin");
  redirect("/?edit=1");
}
