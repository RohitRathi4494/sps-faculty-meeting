import "server-only";
import { db } from "@/lib/supabase/admin";
import type { Invitee, Meeting } from "@/lib/types";

export async function invitationByToken(token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  const { data } = await db().from("meeting_invitees")
    .select("*, staff(*), meeting:meetings(*)").eq("token", token).maybeSingle();
  if (!data) return null;
  const inv = data as Invitee & { meeting: Meeting };
  if (inv.token_expires_at && new Date(inv.token_expires_at) < new Date()) return null;
  if (!inv.staff.active) return null;
  return inv;
}

/** Points are accepted while invites are out, until the deadline (or the meeting's start). */
export function pointsOpen(m: Meeting) {
  if (m.status !== "scheduled") return false;
  const until = m.points_deadline
    ? new Date(m.points_deadline)
    : new Date(`${m.meeting_date}T${m.start_time.slice(0, 5)}:00+05:30`);
  return new Date() < until;
}
