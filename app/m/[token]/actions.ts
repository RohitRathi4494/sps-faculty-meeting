"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/supabase/admin";
import { invitationByToken, pointsOpen } from "./data";

export async function addPoint(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const point = String(formData.get("point") ?? "").trim().slice(0, 2000);
  const inv = await invitationByToken(token);
  if (!inv || !point || !pointsOpen(inv.meeting)) return;
  const { count } = await db().from("teacher_points").select("id", { count: "exact", head: true })
    .eq("meeting_id", inv.meeting_id).eq("staff_id", inv.staff_id);
  if ((count ?? 0) >= 10) return; // simple abuse limit
  await db().from("teacher_points").insert({ meeting_id: inv.meeting_id, staff_id: inv.staff_id, point });
  revalidatePath(`/m/${token}`);
}

export async function withdrawPoint(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const inv = await invitationByToken(token);
  if (!inv || !pointsOpen(inv.meeting)) return;
  await db().from("teacher_points").delete()
    .eq("id", String(formData.get("point_id"))).eq("staff_id", inv.staff_id).eq("status", "pending");
  revalidatePath(`/m/${token}`);
}

export async function acknowledgeMinutes(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const inv = await invitationByToken(token);
  if (!inv || (inv.meeting.status !== "finalised" && inv.meeting.status !== "signed")) return;
  await db().from("meeting_invitees").update({ acknowledged_at: new Date().toISOString() })
    .eq("meeting_id", inv.meeting_id).eq("staff_id", inv.staff_id).is("acknowledged_at", null);
  revalidatePath(`/m/${token}`);
}
