import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/admin";
import { todayIST } from "@/lib/dates";
import { appUrl } from "@/lib/meetings";
import { reminderEmail } from "@/lib/emails";
import { sendAll } from "@/lib/mail";
import type { Invitee, Meeting } from "@/lib/types";

export const dynamic = "force-dynamic";

/** Runs daily (see vercel.json): reminds invitees of meetings happening tomorrow (IST). */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return new NextResponse("Unauthorized", { status: 401 });
  }
  const tomorrow = todayIST(1);
  const { data } = await db().from("meetings").select("*")
    .eq("meeting_date", tomorrow).eq("status", "scheduled").is("reminder_sent_at", null);
  const meetings = (data ?? []) as Meeting[];

  const report: Record<string, { sent: number; failed: string[] }> = {};
  for (const m of meetings) {
    const { data: inv } = await db().from("meeting_invitees").select("*, staff(*)").eq("meeting_id", m.id);
    const invitees = ((inv ?? []) as Invitee[]).filter((i) => i.staff.active);
    report[m.id] = await sendAll(invitees.map((i) => ({
      ...reminderEmail({ name: i.staff.name, meeting: m, link: appUrl(`/m/${i.token}`) }),
      to: i.staff.email, meetingId: m.id, staffId: i.staff.id, kind: "reminder" as const,
    })));
    // If every email failed, leave reminder_sent_at empty so the next run can retry.
    if (report[m.id].sent > 0 || invitees.length === 0) {
      await db().from("meetings").update({ reminder_sent_at: new Date().toISOString() }).eq("id", m.id);
    }
  }
  return NextResponse.json({ date: tomorrow, meetings: meetings.length, report });
}
