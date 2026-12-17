import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { formatShortDate, formatTime, todayIST } from "@/lib/dates";
import { STATUS_LABEL, type Department, type Meeting } from "@/lib/types";

export default async function Dashboard() {
  const user = await requireStaff();
  let q = db().from("meetings").select("*, department:departments(name)").order("meeting_date", { ascending: false }).order("start_time", { ascending: false });
  if (user.role !== "principal") q = q.eq("department_id", user.department_id);
  const { data } = await q;
  const meetings = (data ?? []) as (Meeting & { department: Pick<Department, "name"> })[];

  const today = todayIST();
  const upcoming = meetings.filter((m) => m.meeting_date >= today && m.status !== "finalised" && m.status !== "signed").reverse();
  const past = meetings.filter((m) => !upcoming.includes(m));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Faculty meetings</h1>
          <p className="muted">{user.role === "principal" ? "All departments" : "Your department"}</p>
        </div>
        {user.role === "hod" && <Link className="btn accent" href="/meetings/new">+ Schedule a meeting</Link>}
      </div>

      <section className="card">
        <h2>Upcoming and in progress</h2>
        <MeetingTable meetings={upcoming} showDept={user.role === "principal"} empty="No upcoming meetings." />
      </section>
      <section className="card">
        <h2>Past meetings</h2>
        <MeetingTable meetings={past} showDept={user.role === "principal"} empty="No past meetings yet." />
      </section>
    </>
  );
}

function MeetingTable({ meetings, showDept, empty }: {
  meetings: (Meeting & { department: Pick<Department, "name"> })[]; showDept: boolean; empty: string;
}) {
  if (!meetings.length) return <p className="muted">{empty}</p>;
  return (
    <table className="list">
      <thead>
        <tr><th>Date</th><th>Meeting</th>{showDept && <th>Department</th>}<th>Status</th><th></th></tr>
      </thead>
      <tbody>
        {meetings.map((m) => (
          <tr key={m.id}>
            <td>{formatShortDate(m.meeting_date)}<div className="muted small">{formatTime(m.start_time)}</div></td>
            <td><Link href={`/meetings/${m.id}`}>{m.title}</Link><div className="muted small">{m.venue}</div></td>
            {showDept && <td>{m.department?.name}</td>}
            <td><span className={`badge ${m.status}`}>{STATUS_LABEL[m.status]}</span></td>
            <td><Link className="small" href={`/print/${m.id}`} target="_blank">Print</Link></td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
