import type { Metadata } from "next";
import Link from "next/link";
import { brand } from "@/lib/brand";
import { loadMeetingFor, requireStaff } from "@/lib/auth";
import { loadBundle } from "@/lib/meetings";
import MinutesReport from "@/components/minutes-report";
import { db } from "@/lib/supabase/admin";
import PrintButton from "./print-button";
import "./print.css";

/** Browser "Save as PDF" uses the title as the file name: brand naming convention. */
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const { data } = await db().from("meetings").select("meeting_date, status, department:departments(name)").eq("id", id).maybeSingle();
  if (!data) return {};
  const dept = ((data.department as unknown as { name: string } | null)?.name ?? "Dept").replace(/[^A-Za-z0-9]/g, "");
  const ver = data.status === "finalised" || data.status === "signed" ? "v1" : "draft";
  return { title: `${brand.fileEntity}_MinutesOfMeeting_${dept}_${data.meeting_date}_${ver}` };
}

export default async function PrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireStaff();
  const meeting = await loadMeetingFor(user, id);
  const b = await loadBundle(meeting);
  const final = meeting.status === "finalised" || meeting.status === "signed";

  return (
    <>
      <div className="toolbar">
        <Link href={`/meetings/${meeting.id}`}>← Back to meeting</Link>
        <span style={{ flex: 1 }} />
        {!final && <span className="small">Draft: finalise the minutes before printing for signatures.</span>}
        <PrintButton />
      </div>
      <MinutesReport b={b} printedAt={new Date().toISOString()} />
    </>
  );
}
