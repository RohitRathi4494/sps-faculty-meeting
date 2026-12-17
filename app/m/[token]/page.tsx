import { notFound } from "next/navigation";
import { after } from "next/server";
import TopBar from "@/components/top-bar";
import TaglineBand from "@/components/tagline-band";
import { db } from "@/lib/supabase/admin";
import { loadBundle, ownerName } from "@/lib/meetings";
import { endTime, formatDate, formatDateTime, formatShortDate, formatTime } from "@/lib/dates";
import type { TeacherPoint } from "@/lib/types";
import { invitationByToken, pointsOpen } from "./data";
import { acknowledgeMinutes, addPoint, withdrawPoint } from "./actions";

export const dynamic = "force-dynamic";

export default async function TeacherMeetingPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await invitationByToken(token);
  if (!inv) notFound();
  const m = inv.meeting;
  if (m.status === "draft") notFound();

  after(async () => {
    await db().from("meeting_invitees").update({ last_viewed_at: new Date().toISOString() })
      .eq("meeting_id", inv.meeting_id).eq("staff_id", inv.staff_id);
  });

  const b = await loadBundle(m);
  const myPoints = b.points.filter((p) => p.staff_id === inv.staff_id) as TeacherPoint[];
  const final = m.status === "finalised" || m.status === "signed";
  const canAdd = pointsOpen(m);
  const myActions = b.actions.filter((a) => a.owner_staff_id === inv.staff_id || a.owner_label === "All teachers");
  const tokenField = <input type="hidden" name="token" value={token} />;

  return (
    <>
      <TopBar subtitle={`${b.department.name} Department · Faculty Meeting`}>
        <span style={{ flex: 1 }} />
        <span className="who">{inv.staff.name}</span>
      </TopBar>
      <main className="container narrow">
        <h1>{m.title}</h1>
        <p className="muted">
          {formatDate(m.meeting_date)} · {formatTime(m.start_time)}–{formatTime(endTime(m.start_time, m.duration_min))}
          {m.venue ? ` · ${m.venue}` : ""}
        </p>

        {final ? (
          <>
            <section className="card">
              {inv.acknowledged_at ? (
                <div className="notice ok" style={{ margin: 0 }}>You marked these minutes as read on {formatDateTime(inv.acknowledged_at)}.</div>
              ) : (
                <form action={acknowledgeMinutes} className="row" style={{ justifyContent: "space-between" }}>
                  {tokenField}
                  <span>Kindly read the minutes below, then confirm.</span>
                  <button className="btn accent">I have read the minutes</button>
                </form>
              )}
            </section>

            {myActions.length > 0 && (
              <section className="card">
                <h2>Your action items</h2>
                <table className="list">
                  <thead><tr><th>Action</th><th>Due</th><th>Status</th></tr></thead>
                  <tbody>
                    {myActions.map((a) => (
                      <tr key={a.id}><td>{a.description}</td><td>{formatShortDate(a.due_date)}</td><td>{a.status === "done" ? "Done" : "Open"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}

            <section className="card">
              <h2>Minutes</h2>
              <p className="small muted">
                Present: {b.invitees.filter((i) => i.attendance === "present").map((i) => i.staff.name).join(", ") || "—"}
              </p>
              {b.agenda.map((a, idx) => (
                <div className="agenda-item" key={a.id}>
                  <h3>{idx + 1}. {a.title}</h3>
                  {a.discussion && <p className="pre"><strong>Discussion: </strong>{a.discussion}</p>}
                  {a.decision && <p className="pre"><strong>Decision: </strong>{a.decision}</p>}
                </div>
              ))}
              {m.general_notes && (
                <div className="agenda-item"><h3>Any other business</h3><p className="pre">{m.general_notes}</p></div>
              )}
              {b.actions.length > 0 && (
                <>
                  <h3 style={{ marginTop: 16 }}>All action items</h3>
                  <table className="list">
                    <thead><tr><th>Action</th><th>Responsibility</th><th>Due</th></tr></thead>
                    <tbody>
                      {b.actions.map((a) => (
                        <tr key={a.id}><td>{a.description}</td><td>{ownerName(a, b.staffById)}</td><td>{formatShortDate(a.due_date)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
            </section>
          </>
        ) : (
          <>
            {m.status === "held" && <div className="notice">The meeting has been held. The minutes are being prepared and will appear here.</div>}

            <section className="card">
              <h2>Agenda</h2>
              <ol style={{ paddingLeft: 20, margin: 0 }}>
                {b.agenda.map((a) => (
                  <li key={a.id} style={{ margin: "4px 0" }}>
                    {a.title}{a.duration_min ? <span className="muted"> ({a.duration_min} min)</span> : null}
                    {a.details && <div className="muted small pre">{a.details}</div>}
                  </li>
                ))}
              </ol>
            </section>

            <section className="card">
              <h2>Your points for discussion</h2>
              {myPoints.length === 0 && <p className="muted">You have not added any points.</p>}
              {myPoints.map((p) => (
                <div key={p.id} className="agenda-item">
                  <p className="pre" style={{ margin: 0 }}>{p.point}</p>
                  <div className="row small" style={{ marginTop: 4 }}>
                    <span className={`badge ${p.status === "accepted" ? "finalised" : p.status === "declined" ? "draft" : "held"}`}>
                      {p.status === "accepted" ? "Added to agenda" : p.status === "declined" ? "Not taken up this time" : "Sent to HOD"}
                    </span>
                    {p.status === "pending" && canAdd && (
                      <form action={withdrawPoint}>{tokenField}<input type="hidden" name="point_id" value={p.id} /><button className="linkbtn small">Withdraw</button></form>
                    )}
                  </div>
                </div>
              ))}
              {canAdd ? (
                <form action={addPoint} style={{ marginTop: 12 }}>
                  {tokenField}
                  <div className="field">
                    <label htmlFor="point">Add a point you would like to discuss</label>
                    <textarea id="point" name="point" required maxLength={2000} placeholder="Write the point and any background the HOD should know." />
                  </div>
                  <button className="btn">Send to HOD</button>
                  {m.points_deadline && <span className="muted small"> Points close {formatDateTime(m.points_deadline)}.</span>}
                </form>
              ) : (
                <p className="muted small">Points can no longer be added for this meeting.</p>
              )}
            </section>
          </>
        )}
      </main>
      <TaglineBand />
    </>
  );
}
