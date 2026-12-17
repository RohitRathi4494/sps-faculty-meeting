import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { DEFAULT_AGENDA } from "@/lib/meetings";
import { todayIST } from "@/lib/dates";
import { createMeeting } from "../actions";

export default async function NewMeetingPage() {
  const user = await requireStaff();
  if (user.role !== "hod") redirect("/");

  return (
    <div className="narrow">
      <div className="page-head">
        <div>
          <h1>Schedule a meeting</h1>
          <p className="muted">It is saved as a draft. You can review the agenda and invitees before sending emails.</p>
        </div>
      </div>
      <form action={createMeeting} className="card">
        <div className="field">
          <label htmlFor="title">Meeting title</label>
          <input id="title" name="title" type="text" defaultValue="Computer Science Department Faculty Meeting" required />
        </div>
        <div className="grid3">
          <div className="field">
            <label htmlFor="meeting_date">Date</label>
            <input id="meeting_date" name="meeting_date" type="date" min={todayIST()} required />
          </div>
          <div className="field">
            <label htmlFor="start_time">Start time</label>
            <input id="start_time" name="start_time" type="time" defaultValue="14:30" required />
          </div>
          <div className="field">
            <label htmlFor="duration_min">Duration (minutes)</label>
            <input id="duration_min" name="duration_min" type="number" min={10} step={5} defaultValue={75} />
          </div>
        </div>
        <div className="grid2">
          <div className="field">
            <label htmlFor="venue">Venue</label>
            <input id="venue" name="venue" type="text" placeholder="e.g. Computer Lab 2" />
          </div>
          <div className="field">
            <label htmlFor="points_deadline">Teachers can add points until</label>
            <input id="points_deadline" name="points_deadline" type="datetime-local" />
            <span className="muted small">Leave blank to accept points until the meeting starts.</span>
          </div>
        </div>
        <div className="field">
          <label htmlFor="agenda">Agenda — one item per line, optional minutes after a bar ( | )</label>
          <textarea id="agenda" name="agenda" rows={8} defaultValue={DEFAULT_AGENDA} />
        </div>
        <p className="muted small">All active staff of your department will be added as invitees. You can change this on the next page.</p>
        <button className="btn accent">Create draft meeting</button>
      </form>
    </div>
  );
}
