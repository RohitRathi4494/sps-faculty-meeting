import Link from "next/link";
import { canEditDepartment, loadMeetingFor, requireStaff } from "@/lib/auth";
import { loadBundle } from "@/lib/meetings";
import { db } from "@/lib/supabase/admin";
import { endTime, formatDate, formatDateTime, formatTime, toDateTimeLocalIST } from "@/lib/dates";
import { STATUS_LABEL, type MeetingStatus, type Staff } from "@/lib/types";
import {
  acceptPoint, addAgendaItem, deleteAgendaItem, deleteMeeting, finaliseMeeting, moveAgendaItem,
  removeSignedCopy, reopenMeeting, saveInvitees, sendInvites, setPointStatus, updateAgendaItem,
  updateMeeting, uploadSignedCopy,
} from "../actions";

const FLOW: MeetingStatus[] = ["draft", "scheduled", "held", "finalised", "signed"];

export default async function MeetingPage({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const user = await requireStaff();
  const meeting = await loadMeetingFor(user, id);
  const b = await loadBundle(meeting);
  const canEdit = canEditDepartment(user, meeting.department_id);
  const open = meeting.status !== "finalised" && meeting.status !== "signed";
  const editable = canEdit && open;
  const stage = FLOW.indexOf(meeting.status);

  const { data: deptStaffData } = await db().from("staff").select("*")
    .eq("department_id", meeting.department_id).eq("active", true).order("name");
  const deptStaff = (deptStaffData ?? []) as Staff[];
  const invitedIds = new Set(b.invitees.map((i) => i.staff_id));
  const pendingPoints = b.points.filter((p) => p.status === "pending");
  const acked = b.invitees.filter((i) => i.acknowledged_at).length;
  const hidden = <input type="hidden" name="meeting_id" value={meeting.id} />;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">{b.department.name} Department</p>
          <h1>{meeting.title}</h1>
          <p className="muted" style={{ margin: 0 }}>
            {formatDate(meeting.meeting_date)} · {formatTime(meeting.start_time)}–{formatTime(endTime(meeting.start_time, meeting.duration_min))}
            {meeting.venue ? ` · ${meeting.venue}` : ""}
          </p>
          <ul className="steps">
            {FLOW.map((s, i) => <li key={s} className={i <= stage ? "done" : ""}>{STATUS_LABEL[s]}</li>)}
          </ul>
        </div>
        <div className="row">
          <Link className="btn" href={`/meetings/${meeting.id}/conduct`}>
            {open && canEdit ? "Record attendance & minutes" : "View minutes"}
          </Link>
          <Link className="btn secondary" href={`/print/${meeting.id}`} target="_blank">Print report</Link>
        </div>
      </div>

      {sp.sent !== undefined && (
        <div className={`notice ${sp.failed ? "warn" : "ok"}`}>
          Emails sent: {sp.sent}.{sp.failed ? ` Could not send to: ${sp.failed}.` : ""}
        </div>
      )}
      {sp.minutes_sent !== undefined && (
        <div className={`notice ${sp.failed ? "warn" : "ok"}`}>
          Minutes finalised and emailed to {sp.minutes_sent} staff.{sp.failed ? ` Could not send to: ${sp.failed}.` : ""}
        </div>
      )}
      {editable && pendingPoints.length > 0 && (
        <div className="notice warn">{pendingPoints.length} new point{pendingPoints.length > 1 ? "s" : ""} from teachers waiting for your review below.</div>
      )}

      {/* ---------------- Details ---------------- */}
      {editable && (
        <section className="card">
          <h2>Meeting details</h2>
          <form action={updateMeeting}>
            {hidden}
            <div className="field"><label>Title</label><input name="title" type="text" defaultValue={meeting.title} required /></div>
            <div className="grid3">
              <div className="field"><label>Date</label><input name="meeting_date" type="date" defaultValue={meeting.meeting_date} required /></div>
              <div className="field"><label>Start time</label><input name="start_time" type="time" defaultValue={meeting.start_time.slice(0, 5)} required /></div>
              <div className="field"><label>Duration (minutes)</label><input name="duration_min" type="number" min={10} step={5} defaultValue={meeting.duration_min} /></div>
            </div>
            <div className="grid2">
              <div className="field"><label>Venue</label><input name="venue" type="text" defaultValue={meeting.venue ?? ""} /></div>
              <div className="field"><label>Teachers can add points until</label><input name="points_deadline" type="datetime-local" defaultValue={toDateTimeLocalIST(meeting.points_deadline)} /></div>
            </div>
            <button className="btn secondary">Save details</button>
            {meeting.invites_sent_at && <span className="muted small"> After changing details, use “Send update” below so teachers know.</span>}
          </form>
        </section>
      )}

      {/* ---------------- Agenda ---------------- */}
      <section className="card">
        <h2>Agenda</h2>
        {b.agenda.length === 0 && <p className="muted">No agenda items yet.</p>}
        {b.agenda.map((item, idx) => (
          <div key={item.id} className="agenda-item">
            {editable ? (
              <>
                <form action={updateAgendaItem} id={`ag-${item.id}`}>
                  {hidden}
                  <input type="hidden" name="item_id" value={item.id} />
                  <div className="row" style={{ alignItems: "flex-start" }}>
                    <strong style={{ minWidth: 24, paddingTop: 8 }}>{idx + 1}.</strong>
                    <div style={{ flex: 1 }}>
                      <input name="title" type="text" defaultValue={item.title} required aria-label="Agenda item" />
                      <textarea name="details" defaultValue={item.details ?? ""} placeholder="Details (optional)" style={{ minHeight: 50, marginTop: 6 }} />
                    </div>
                    <input name="duration_min" type="number" min={1} defaultValue={item.duration_min ?? ""} placeholder="min" style={{ width: 80 }} aria-label="Minutes" />
                  </div>
                </form>
                <div className="row" style={{ marginTop: 6, paddingLeft: 32 }}>
                  <button className="btn small secondary" form={`ag-${item.id}`}>Save</button>
                  <form action={moveAgendaItem}>{hidden}<input type="hidden" name="item_id" value={item.id} /><input type="hidden" name="dir" value="up" /><button className="btn small secondary" disabled={idx === 0} aria-label="Move up">↑</button></form>
                  <form action={moveAgendaItem}>{hidden}<input type="hidden" name="item_id" value={item.id} /><input type="hidden" name="dir" value="down" /><button className="btn small secondary" disabled={idx === b.agenda.length - 1} aria-label="Move down">↓</button></form>
                  <form action={deleteAgendaItem}>{hidden}<input type="hidden" name="item_id" value={item.id} /><button className="linkbtn small">Remove</button></form>
                  {item.source === "teacher" && <span className="badge teacher">Raised by {b.staffById.get(item.raised_by ?? "")?.name ?? "teacher"}</span>}
                </div>
              </>
            ) : (
              <div>
                <strong>{idx + 1}. {item.title}</strong>
                {item.duration_min ? <span className="muted"> ({item.duration_min} min)</span> : null}
                {item.source === "teacher" && <> <span className="badge teacher">Raised by {b.staffById.get(item.raised_by ?? "")?.name ?? "teacher"}</span></>}
                {item.details && <p className="pre muted">{item.details}</p>}
              </div>
            )}
          </div>
        ))}
        {editable && (
          <form action={addAgendaItem} className="row" style={{ marginTop: 12 }}>
            {hidden}
            <input name="title" type="text" placeholder="New agenda item" required style={{ flex: 1, minWidth: 220 }} />
            <input name="duration_min" type="number" min={1} placeholder="min" style={{ width: 80 }} />
            <button className="btn secondary">Add item</button>
          </form>
        )}
      </section>

      {/* ---------------- Teacher points ---------------- */}
      <section className="card">
        <h2>Points from teachers ({b.points.length})</h2>
        {b.points.length === 0 ? (
          <p className="muted">No points yet. Teachers can add them from the link in their invite email.</p>
        ) : (
          <table className="list">
            <thead><tr><th>Teacher</th><th>Point</th><th>Status</th>{editable && <th></th>}</tr></thead>
            <tbody>
              {b.points.map((p) => (
                <tr key={p.id}>
                  <td>{p.staff.name}<div className="muted small">{formatDateTime(p.created_at)}</div></td>
                  <td className="pre">{p.point}</td>
                  <td><span className={`badge ${p.status === "accepted" ? "finalised" : p.status === "declined" ? "draft" : "held"}`}>{p.status === "accepted" ? "On agenda" : p.status === "declined" ? "Not taken up" : "Pending"}</span></td>
                  {editable && (
                    <td style={{ whiteSpace: "nowrap" }}>
                      {p.status !== "accepted" && (
                        <form action={acceptPoint} style={{ display: "inline" }}>{hidden}<input type="hidden" name="point_id" value={p.id} /><button className="btn small">Add to agenda</button></form>
                      )}{" "}
                      {p.status === "pending" ? (
                        <form action={setPointStatus} style={{ display: "inline" }}>{hidden}<input type="hidden" name="point_id" value={p.id} /><input type="hidden" name="status" value="declined" /><button className="linkbtn small">Decline</button></form>
                      ) : (
                        <form action={setPointStatus} style={{ display: "inline" }}>{hidden}<input type="hidden" name="point_id" value={p.id} /><input type="hidden" name="status" value="pending" /><button className="linkbtn small">Undo</button></form>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* ---------------- Invitees ---------------- */}
      <section className="card">
        <h2>Invitees ({b.invitees.length})</h2>
        {editable ? (
          <form action={saveInvitees}>
            {hidden}
            <table className="list">
              <thead><tr><th>Invite</th><th>Name</th><th>Email</th><th>Opened link</th></tr></thead>
              <tbody>
                {deptStaff.map((s) => {
                  const inv = b.invitees.find((i) => i.staff_id === s.id);
                  return (
                    <tr key={s.id}>
                      <td><input type="checkbox" name="staff_id" value={s.id} defaultChecked={invitedIds.has(s.id)} aria-label={`Invite ${s.name}`} /></td>
                      <td>{s.name}<div className="muted small">{s.designation}</div></td>
                      <td className="small">{s.email}</td>
                      <td className="small">{inv?.last_viewed_at ? formatDateTime(inv.last_viewed_at) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="row" style={{ marginTop: 12 }}>
              <button className="btn secondary">Save invitee list</button>
            </div>
          </form>
        ) : (
          <table className="list">
            <thead><tr><th>Name</th><th>Attendance</th><th>Read minutes</th></tr></thead>
            <tbody>
              {b.invitees.map((i) => (
                <tr key={i.staff_id}>
                  <td>{i.staff.name}<div className="muted small">{i.staff.designation}</div></td>
                  <td>{i.attendance ? i.attendance[0].toUpperCase() + i.attendance.slice(1) : "—"}</td>
                  <td>{i.acknowledged_at ? `✓ ${formatDateTime(i.acknowledged_at)}` : "Not yet"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {editable && (
          <form action={sendInvites} style={{ marginTop: 16, borderTop: "1px solid var(--border)", paddingTop: 16 }}>
            {hidden}
            {meeting.invites_sent_at ? (
              <>
                <p className="muted small">Invites sent on {formatDateTime(meeting.invites_sent_at)}.{meeting.reminder_sent_at ? ` Reminder sent ${formatDateTime(meeting.reminder_sent_at)}.` : " A reminder goes out automatically the day before."}</p>
                <button className="btn secondary">Send update to all invitees</button>
              </>
            ) : (
              <>
                <p className="muted small">Save the invitee list first if you changed it. Each teacher gets the details, the agenda and a personal link to add points.</p>
                <button className="btn accent">Send invites by email</button>
              </>
            )}
          </form>
        )}
      </section>

      {/* ---------------- Finalise / sign ---------------- */}
      {canEdit && (
        <section className="card">
          <h2>Minutes and signatures</h2>
          {open ? (
            <form action={finaliseMeeting}>
              {hidden}
              <p>Once attendance and minutes are recorded, finalise them. Teachers will see the minutes on their link and can mark them as read.</p>
              <label className="row" style={{ fontWeight: 400 }}>
                <input type="checkbox" name="email_minutes" defaultChecked /> Email the minutes to all invitees
              </label>
              <div style={{ marginTop: 12 }}>
                <button className="btn accent" disabled={meeting.status === "draft"}>Finalise minutes</button>
                {meeting.status === "draft" && <span className="muted small"> Send invites first.</span>}
              </div>
            </form>
          ) : (
            <>
              <p>Minutes finalised on {formatDateTime(meeting.finalised_at)}. <strong>{acked} of {b.invitees.length}</strong> staff have marked them as read.</p>
              <div className="row">
                <Link className="btn" href={`/print/${meeting.id}`} target="_blank">Print for signatures</Link>
                {meeting.status === "finalised" && (
                  <form action={reopenMeeting}>{hidden}<button className="btn secondary">Reopen to correct minutes</button></form>
                )}
              </div>
              <div style={{ marginTop: 16, borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                {meeting.signed_copy_path ? (
                  <div className="row">
                    <span className="badge signed">Signed copy filed</span>
                    <a href={`/api/signed-copy/${meeting.id}`} target="_blank" rel="noreferrer">View signed copy</a>
                    <form action={removeSignedCopy}>{hidden}<button className="linkbtn small">Remove</button></form>
                  </div>
                ) : (
                  <form action={uploadSignedCopy} className="row">
                    {hidden}
                    <label style={{ margin: 0 }}>Upload scanned signed copy (PDF or image)</label>
                    <input type="file" name="file" accept="application/pdf,image/*" required />
                    <button className="btn secondary">Upload</button>
                  </form>
                )}
              </div>
            </>
          )}
        </section>
      )}
      {!canEdit && meeting.signed_copy_path && (
        <p><a href={`/api/signed-copy/${meeting.id}`} target="_blank" rel="noreferrer">View signed copy</a></p>
      )}

      {canEdit && meeting.status === "draft" && (
        <form action={deleteMeeting}>{hidden}<button className="linkbtn small">Delete this draft meeting</button></form>
      )}
    </>
  );
}
