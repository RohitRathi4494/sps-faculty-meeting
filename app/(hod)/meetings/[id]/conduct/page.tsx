import Link from "next/link";
import { canEditDepartment, loadMeetingFor, requireStaff } from "@/lib/auth";
import { loadBundle, ownerName } from "@/lib/meetings";
import { formatDate, formatShortDate, formatTime } from "@/lib/dates";
import type { Attendance } from "@/lib/types";
import { saveConduct } from "../../actions";

const ATT: { v: Attendance; label: string }[] = [
  { v: "present", label: "Present" },
  { v: "absent", label: "Absent" },
  { v: "leave", label: "On leave" },
];

export default async function ConductPage({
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
  const editable = canEditDepartment(user, meeting.department_id)
    && meeting.status !== "finalised" && meeting.status !== "signed";
  const present = b.invitees.filter((i) => i.attendance === "present").length;

  return (
    <>
      <div className="page-head">
        <div>
          <p className="muted small" style={{ margin: 0 }}><Link href={`/meetings/${meeting.id}`}>← {meeting.title}</Link></p>
          <h1>Attendance and minutes</h1>
          <p className="muted" style={{ margin: 0 }}>{formatDate(meeting.meeting_date)} · {formatTime(meeting.start_time)}{meeting.venue ? ` · ${meeting.venue}` : ""}</p>
        </div>
        <Link className="btn secondary" href={`/print/${meeting.id}`} target="_blank">Print preview</Link>
      </div>

      {sp.saved && <div className="notice ok">Saved.</div>}
      {!editable && <div className="notice">These minutes are final and read-only.{canEditDepartment(user, meeting.department_id) && meeting.status === "finalised" ? " Reopen the meeting from its page to correct them." : ""}</div>}

      <form action={saveConduct}>
        <input type="hidden" name="meeting_id" value={meeting.id} />
        <fieldset disabled={!editable} style={{ border: 0, padding: 0, margin: 0 }}>

          <section className="card">
            <h2>Attendance <span className="muted small">({present} of {b.invitees.length} present)</span></h2>
            <table className="list">
              <tbody>
                {b.invitees.map((i) => (
                  <tr key={i.staff_id}>
                    <td>{i.staff.name}<div className="muted small">{i.staff.designation}</div></td>
                    <td>
                      <div className="row">
                        {ATT.map((a) => (
                          <label key={a.v} className="row" style={{ fontWeight: 400, margin: 0, gap: 4 }}>
                            <input type="radio" name={`att_${i.staff_id}`} value={a.v} defaultChecked={i.attendance === a.v} />
                            {a.label}
                          </label>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card">
            <h2>Discussion and decisions</h2>
            {b.agenda.length === 0 && <p className="muted">No agenda items. Add them on the meeting page.</p>}
            {b.agenda.map((item, idx) => (
              <div key={item.id} className="agenda-item">
                <h3>
                  {idx + 1}. {item.title}
                  {item.source === "teacher" && <> <span className="badge teacher">Raised by {b.staffById.get(item.raised_by ?? "")?.name ?? "teacher"}</span></>}
                </h3>
                {item.details && <p className="pre muted small">{item.details}</p>}
                <div className="grid2">
                  <div>
                    <label htmlFor={`disc_${item.id}`}>Discussion</label>
                    <textarea id={`disc_${item.id}`} name={`disc_${item.id}`} defaultValue={item.discussion ?? ""} rows={4} />
                  </div>
                  <div>
                    <label htmlFor={`dec_${item.id}`}>Decision / outcome</label>
                    <textarea id={`dec_${item.id}`} name={`dec_${item.id}`} defaultValue={item.decision ?? ""} rows={4} />
                  </div>
                </div>
              </div>
            ))}
            <div className="field" style={{ marginTop: 12 }}>
              <label htmlFor="general_notes">Any other business / closing remarks</label>
              <textarea id="general_notes" name="general_notes" defaultValue={meeting.general_notes ?? ""} />
            </div>
            {editable && <button className="btn" name="intent" value="save">Save attendance and minutes</button>}
          </section>

          <section className="card" id="actions">
            <h2>Action items</h2>
            {b.actions.length === 0 ? <p className="muted">No action items yet.</p> : (
              <table className="list">
                <thead><tr><th>Action</th><th>Owner</th><th>Due</th><th>Status</th>{editable && <th></th>}</tr></thead>
                <tbody>
                  {b.actions.map((a) => (
                    <tr key={a.id}>
                      <td>{a.description}</td>
                      <td>{ownerName(a, b.staffById)}</td>
                      <td>{formatShortDate(a.due_date)}</td>
                      <td>{a.status === "done" ? "Done" : "Open"}</td>
                      {editable && (
                        <td style={{ whiteSpace: "nowrap" }}>
                          <button className="btn small secondary" name="intent" value={`${a.status === "done" ? "action_open" : "action_done"}:${a.id}`}>
                            {a.status === "done" ? "Reopen" : "Mark done"}
                          </button>{" "}
                          <button className="linkbtn small" name="intent" value={`delete_action:${a.id}`}>Delete</button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {editable && (
              <div style={{ marginTop: 16, borderTop: "1px solid var(--border)", paddingTop: 16 }}>
                <h3>Add an action item</h3>
                <div className="field">
                  <label htmlFor="new_description">What needs to be done</label>
                  <input id="new_description" name="new_description" type="text" placeholder="e.g. Submit AI problem-solving plan" />
                </div>
                <div className="grid3">
                  <div className="field">
                    <label htmlFor="new_owner">Owner</label>
                    <select id="new_owner" name="new_owner" defaultValue="">
                      <option value="">— Select —</option>
                      <option value="__all">All teachers</option>
                      {b.invitees.map((i) => <option key={i.staff_id} value={i.staff_id}>{i.staff.name}</option>)}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="new_due_date">Due date</label>
                    <input id="new_due_date" name="new_due_date" type="date" />
                  </div>
                  <div className="field">
                    <label htmlFor="new_agenda_item_id">Related agenda item</label>
                    <select id="new_agenda_item_id" name="new_agenda_item_id" defaultValue="">
                      <option value="">— None —</option>
                      {b.agenda.map((i, idx) => <option key={i.id} value={i.id}>{idx + 1}. {i.title}</option>)}
                    </select>
                  </div>
                </div>
                <button className="btn secondary" name="intent" value="add_action">Add action item</button>
                <span className="muted small"> Also saves everything above.</span>
              </div>
            )}
          </section>

          {b.carried.length > 0 && (
            <section className="card">
              <h2>Still open from earlier meetings</h2>
              <table className="list">
                <thead><tr><th>Action</th><th>From meeting</th><th>Owner</th><th>Due</th>{editable && <th></th>}</tr></thead>
                <tbody>
                  {b.carried.map((a) => (
                    <tr key={a.id}>
                      <td>{a.description}</td>
                      <td className="small">{formatShortDate(a.meeting.meeting_date)}</td>
                      <td>{ownerName(a, b.staffById)}</td>
                      <td>{formatShortDate(a.due_date)}</td>
                      {editable && (
                        <td><button className="btn small secondary" name="intent" value={`action_done:${a.id}`}>Mark done</button></td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </fieldset>
      </form>
    </>
  );
}
