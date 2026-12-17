import { brand } from "@/lib/brand";
import { endTime, formatDateTime, formatShortDate, formatTime } from "@/lib/dates";
import { ownerName } from "@/lib/format";
import type { MeetingBundle } from "@/lib/meetings";
import TaglineBand from "./tagline-band";

const ATT_LABEL = { present: "Present", absent: "Absent", leave: "On leave" } as const;

/** The A4 minutes report (presentational; data comes from the print page). */
export default function MinutesReport({ b, printedAt }: { b: MeetingBundle; printedAt: string }) {
  const meeting = b.meeting;
  const final = meeting.status === "finalised" || meeting.status === "signed";
  const hod = b.invitees.find((i) => i.staff.role === "hod")?.staff;
  const count = (a: keyof typeof ATT_LABEL) => b.invitees.filter((i) => i.attendance === a).length;
  const present = b.invitees.filter((i) => i.attendance === "present");
  const absent = b.invitees.filter((i) => i.attendance === "absent" || i.attendance === "leave");

  return (
    <article className="report">
      {!final && <div className="draft-mark">DRAFT</div>}

      <table className="flow">
        <tbody><tr><td style={{ padding: 0 }}>
          <header className="head">
            <div className="centre">
              <div className="school">{brand.headerName}</div>
              <div className="addr">{brand.shortAddress}</div>
              <div className="doctype">MINUTES OF FACULTY MEETING</div>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="logo" src={brand.logos.onLight} alt="Salwan Public School" />
          </header>

          <div className="subject">Subject: {meeting.title}</div>

          <div className="pad">
            <div className="refline">
              <span>Department: {b.department.name}</span>
              <span>Date: {formatShortDate(meeting.meeting_date)}</span>
            </div>

            <table className="kv">
              <tbody>
                <tr><td>Time</td><td>{formatTime(meeting.start_time)} – {formatTime(endTime(meeting.start_time, meeting.duration_min))}</td></tr>
                <tr><td>Venue</td><td>{meeting.venue || "—"}</td></tr>
                <tr><td>Chaired by</td><td>{hod ? `${hod.name}${hod.designation ? `, ${hod.designation}` : ""}` : "—"}</td></tr>
                <tr><td>Attendance</td><td>{count("present")} present, {count("absent")} absent, {count("leave")} on leave ({b.invitees.length} invited)</td></tr>
              </tbody>
            </table>

            <h2>Members Present</h2>
            <p>{present.length ? present.map((i) => i.staff.name).join(", ") : "—"}</p>
            {absent.length > 0 && (
              <>
                <h2>Absent or On Leave</h2>
                <p>{absent.map((i) => `${i.staff.name} (${ATT_LABEL[i.attendance!]})`).join(", ")}</p>
              </>
            )}

            <h2>Agenda</h2>
            <ol style={{ margin: 0, paddingLeft: 22 }}>
              {b.agenda.map((a) => <li key={a.id}>{a.title}</li>)}
            </ol>

            <h2>Proceedings</h2>
            {b.agenda.map((a, idx) => (
              <div className="item" key={a.id}>
                <div className="t">{idx + 1}. {a.title}</div>
                {a.source === "teacher" && <div className="raised">Point raised by {b.staffById.get(a.raised_by ?? "")?.name ?? "a teacher"}</div>}
                {a.discussion && <div className="pre"><span className="lbl">Discussion: </span>{a.discussion}</div>}
                {a.decision && <div className="pre"><span className="lbl">Decision: </span>{a.decision}</div>}
                {!a.discussion && !a.decision && <div className="raised">No notes recorded.</div>}
              </div>
            ))}
            {meeting.general_notes && (
              <div className="item">
                <div className="t">Any Other Business</div>
                <div className="pre">{meeting.general_notes}</div>
              </div>
            )}

            {b.actions.length > 0 && (
              <>
                <h2>Action Items</h2>
                <table className="grid">
                  <thead><tr><th style={{ width: 28 }}>#</th><th>Action</th><th style={{ width: "25%" }}>Responsibility</th><th style={{ width: "16%" }}>Due Date</th></tr></thead>
                  <tbody>
                    {b.actions.map((a, i) => (
                      <tr key={a.id}><td>{i + 1}</td><td>{a.description}</td><td className="first">{ownerName(a, b.staffById)}</td><td>{formatShortDate(a.due_date)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            {b.carried.length > 0 && (
              <>
                <h2>Pending from Earlier Meetings</h2>
                <table className="grid">
                  <thead><tr><th>Action</th><th style={{ width: "17%" }}>Meeting of</th><th style={{ width: "23%" }}>Responsibility</th><th style={{ width: "15%" }}>Due Date</th></tr></thead>
                  <tbody>
                    {b.carried.map((a) => (
                      <tr key={a.id}><td>{a.description}</td><td>{formatShortDate(a.meeting.meeting_date)}</td><td className="first">{ownerName(a, b.staffById)}</td><td>{formatShortDate(a.due_date)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </>
            )}

            <h2>Signatures of Staff</h2>
            <table className="grid sig">
              <thead><tr><th style={{ width: 28 }}>#</th><th>Name</th><th style={{ width: "25%" }}>Designation</th><th style={{ width: "13%" }}>Attendance</th><th style={{ width: "24%" }}>Signature</th></tr></thead>
              <tbody>
                {b.invitees.map((i, idx) => (
                  <tr key={i.staff_id}>
                    <td>{idx + 1}</td>
                    <td className="first">{i.staff.name}</td>
                    <td>{i.staff.designation ?? ""}</td>
                    <td>{i.attendance ? ATT_LABEL[i.attendance] : ""}</td>
                    <td></td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ breakInside: "avoid" }}>
              <div className="sign-blocks">
                <div>Head of Department<br />{hod?.name ?? ""}</div>
                <div>Principal</div>
              </div>

              <p className="foot">
                {final ? `Minutes finalised on ${formatDateTime(meeting.finalised_at)}` : "Draft minutes"} · Printed on {formatDateTime(printedAt)}
              </p>
            </div>
          </div>
        </td></tr></tbody>
        <tfoot><tr><td /></tr></tfoot>
      </table>

      <TaglineBand />
    </article>
  );
}
