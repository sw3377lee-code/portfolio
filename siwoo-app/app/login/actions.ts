"use server";
import { redirect } from "next/navigation";
import { createClient } from "@/src/lib/supabase/server";
export async function login(form: FormData) {
  const email = String(form.get("email") ?? "").trim();
  const password = String(form.get("password") ?? "");
  const db = await createClient();
  const { error } = await db.auth.signInWithPassword({ email, password });
  if (error) redirect("/login?error=1");
  redirect("/admin");
}
export async function logout() {
  const db = await createClient();
  await db.auth.signOut();
  redirect("/");
}
