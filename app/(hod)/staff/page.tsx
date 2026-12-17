import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import type { Staff } from "@/lib/types";
import { addStaff, setStaffActive, updateStaff } from "./actions";

export default async function StaffPage() {
  const user = await requireStaff();
  if (user.role !== "hod") redirect("/");
  const { data } = await db().from("staff").select("*")
    .eq("department_id", user.department_id).order("active", { ascending: false }).order("name");
  const staff = (data ?? []) as Staff[];

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Department staff</h1>
          <p className="muted">Everyone here is invited to new meetings by default. Inactive staff are skipped.</p>
        </div>
      </div>

      <section className="card">
        <h2>Add a teacher</h2>
        <form action={addStaff} className="grid3">
          <div><label htmlFor="n">Name</label><input id="n" name="name" type="text" required /></div>
          <div><label htmlFor="e">Email</label><input id="e" name="email" type="email" required /></div>
          <div><label htmlFor="d">Designation</label><input id="d" name="designation" type="text" placeholder="e.g. PGT Computer Science" /></div>
          <div><button className="btn">Add teacher</button></div>
        </form>
      </section>

      <section className="card">
        <h2>{staff.filter((s) => s.active).length} active staff</h2>
        <table className="list">
          <thead><tr><th>Name</th><th>Email</th><th>Designation</th><th></th></tr></thead>
          <tbody>
            {staff.map((s) => (
              <tr key={s.id} style={s.active ? undefined : { opacity: 0.55 }}>
                <td colSpan={3}>
                  <form action={updateStaff} className="grid3" id={`f-${s.id}`}>
                    <input type="hidden" name="id" value={s.id} />
                    <input name="name" type="text" defaultValue={s.name} aria-label="Name" />
                    <input name="email" type="email" defaultValue={s.email} aria-label="Email" />
                    <input name="designation" type="text" defaultValue={s.designation ?? ""} aria-label="Designation" />
                  </form>
                  {s.role !== "teacher" && <span className="badge" style={{ marginTop: 6 }}>{s.role.toUpperCase()}</span>}
                </td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="btn small secondary" form={`f-${s.id}`}>Save</button>{" "}
                  {s.id !== user.id && (
                    <form action={setStaffActive} style={{ display: "inline" }}>
                      <input type="hidden" name="id" value={s.id} />
                      <input type="hidden" name="active" value={String(!s.active)} />
                      <button className="linkbtn small">{s.active ? "Deactivate" : "Reactivate"}</button>
                    </form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
