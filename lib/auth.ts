import "server-only";
import { redirect, notFound } from "next/navigation";
import { cache } from "react";
import { createAuthClient } from "./supabase/server";
import { db } from "./supabase/admin";
import type { Meeting, Staff } from "./types";

/** The signed-in HOD/principal, or null. Teachers never sign in. */
export const getCurrentStaff = cache(async (): Promise<Staff | null> => {
  const supabase = await createAuthClient();
  const { data } = await supabase.auth.getUser();
  const email = data.user?.email?.toLowerCase();
  if (!email) return null;
  const { data: staff } = await db()
    .from("staff")
    .select("*")
    .ilike("email", email)
    .eq("active", true)
    .in("role", ["hod", "principal"])
    .maybeSingle();
  return (staff as Staff) ?? null;
});

export async function requireStaff(): Promise<Staff> {
  const staff = await getCurrentStaff();
  if (!staff) redirect("/login");
  return staff;
}

export function canEditDepartment(user: Staff, departmentId: string) {
  return user.role === "hod" && user.department_id === departmentId;
}

export function canViewDepartment(user: Staff, departmentId: string) {
  return user.role === "principal" || user.department_id === departmentId;
}

/** Load a meeting the user may see; 404 otherwise. */
export async function loadMeetingFor(user: Staff, id: string): Promise<Meeting> {
  const { data } = await db().from("meetings").select("*").eq("id", id).maybeSingle();
  const meeting = data as Meeting | null;
  if (!meeting || !canViewDepartment(user, meeting.department_id)) notFound();
  return meeting;
}

/** For server actions: the meeting must belong to the HOD's own department. */
export async function requireEditableMeeting(id: string) {
  const user = await requireStaff();
  const meeting = await loadMeetingFor(user, id);
  if (!canEditDepartment(user, meeting.department_id)) {
    throw new Error("Only the department's HOD can change this meeting.");
  }
  return { user, meeting };
}
