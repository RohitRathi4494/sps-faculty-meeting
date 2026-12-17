"use server";

import { redirect } from "next/navigation";
import { createAuthClient } from "@/lib/supabase/server";
import { db } from "@/lib/supabase/admin";

export async function signIn(_prev: string | null, formData: FormData): Promise<string | null> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const supabase = await createAuthClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return "Email or password is incorrect.";
  // A valid auth user who is not an active HOD/principal gets no further than /login.
  const { data: staff } = await db().from("staff").select("id")
    .ilike("email", email.toLowerCase()).eq("active", true).in("role", ["hod", "principal"]).maybeSingle();
  if (!staff) {
    await supabase.auth.signOut();
    return "This account does not have access to Faculty Meeting.";
  }
  redirect("/");
}

export async function signOut() {
  const supabase = await createAuthClient();
  await supabase.auth.signOut();
  redirect("/login");
}
