"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireEditableMeeting, requireStaff } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";
import { fromDateTimeLocalIST } from "@/lib/dates";
import { appUrl, loadBundle } from "@/lib/meetings";
import { inviteEmail, minutesEmail } from "@/lib/emails";
import { sendAll } from "@/lib/mail";
import type { Meeting } from "@/lib/types";

const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const optStr = (f: FormData, k: string) => str(f, k) || null;
const optInt = (f: FormData, k: string) => {
  const n = parseInt(str(f, k), 10);
  return Number.isFinite(n) && n > 0 ? n : null;
};

function assertOpen(m: Meeting) {
  if (m.status === "finalised" || m.status === "signed") {
    throw new Error("The minutes are final. Reopen the meeting to make changes.");
  }
}

function refresh(id: string) {
  revalidatePath(`/meetings/${id}`);
  revalidatePath(`/meetings/${id}/conduct`);
  revalidatePath(`/print/${id}`);
  revalidatePath("/");
}

/** "Title | 10" per line -> agenda rows */
function parseAgenda(text: string) {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line, i) => {
      const [title, mins] = line.split("|").map((s) => s.trim());
      const n = parseInt(mins ?? "", 10);
      return { title, duration_min: Number.isFinite(n) && n > 0 ? n : null, position: (i + 1) * 10 };
    });
}

// ---------------------------------------------------------------------------
// Create / edit meeting
// ---------------------------------------------------------------------------
export async function createMeeting(formData: FormData) {
  const user = await requireStaff();
  if (user.role !== "hod") throw new Error("Only a HOD can schedule meetings.");
  const sb = db();

  const { data: meeting, error } = await sb.from("meetings").insert({
    department_id: user.department_id,
    title: str(formData, "title") || "Department Faculty Meeting",
    meeting_date: str(formData, "meeting_date"),
    start_time: str(formData, "start_time"),
    duration_min: optInt(formData, "duration_min") ?? 60,
    venue: optStr(formData, "venue"),
    points_deadline: fromDateTimeLocalIST(optStr(formData, "points_deadline")),
    created_by: user.id,
  }).select().single();
  if (error || !meeting) throw new Error(error?.message ?? "Could not create the meeting.");

  const items = parseAgenda(str(formData, "agenda"));
  if (items.length) {
    await sb.from("agenda_items").insert(items.map((i) => ({ ...i, meeting_id: meeting.id, source: "hod" })));
  }

  const { data: staff } = await sb.from("staff").select("id")
    .eq("department_id", user.department_id).eq("active", true);
  if (staff?.length) {
    await sb.from("meeting_invitees").insert(staff.map((s) => ({ meeting_id: meeting.id, staff_id: s.id })));
  }

  redirect(`/meetings/${meeting.id}`);
}

export async function updateMeeting(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  await db().from("meetings").update({
    title: str(formData, "title"),
    meeting_date: str(formData, "meeting_date"),
    start_time: str(formData, "start_time"),
    duration_min: optInt(formData, "duration_min") ?? meeting.duration_min,
    venue: optStr(formData, "venue"),
    points_deadline: fromDateTimeLocalIST(optStr(formData, "points_deadline")),
  }).eq("id", id);
  refresh(id);
}

export async function deleteMeeting(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  if (meeting.status !== "draft") throw new Error("Only a draft (invites not sent) can be deleted.");
  await db().from("meetings").delete().eq("id", id);
  revalidatePath("/");
  redirect("/");
}

// ---------------------------------------------------------------------------
// Agenda
// ---------------------------------------------------------------------------
export async function addAgendaItem(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  const title = str(formData, "title");
  if (!title) return;
  const { data: last } = await db().from("agenda_items").select("position")
    .eq("meeting_id", id).order("position", { ascending: false }).limit(1).maybeSingle();
  await db().from("agenda_items").insert({
    meeting_id: id, title, details: optStr(formData, "details"),
    duration_min: optInt(formData, "duration_min"), position: (last?.position ?? 0) + 10, source: "hod",
  });
  refresh(id);
}

export async function updateAgendaItem(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  await db().from("agenda_items").update({
    title: str(formData, "title"), details: optStr(formData, "details"),
    duration_min: optInt(formData, "duration_min"),
  }).eq("id", str(formData, "item_id")).eq("meeting_id", id);
  refresh(id);
}

export async function deleteAgendaItem(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  const itemId = str(formData, "item_id");
  await db().from("teacher_points").update({ status: "pending", agenda_item_id: null }).eq("agenda_item_id", itemId);
  await db().from("agenda_items").delete().eq("id", itemId).eq("meeting_id", id);
  refresh(id);
}

export async function moveAgendaItem(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  const { data } = await db().from("agenda_items").select("id, position")
    .eq("meeting_id", id).order("position").order("created_at");
  const items = data ?? [];
  const idx = items.findIndex((i) => i.id === str(formData, "item_id"));
  const swap = str(formData, "dir") === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swap < 0 || swap >= items.length) return;
  [items[idx], items[swap]] = [items[swap], items[idx]];
  await Promise.all(items.map((it, i) =>
    db().from("agenda_items").update({ position: (i + 1) * 10 }).eq("id", it.id)));
  refresh(id);
}

// ---------------------------------------------------------------------------
// Teacher points
// ---------------------------------------------------------------------------
export async function acceptPoint(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  const sb = db();
  const { data: point } = await sb.from("teacher_points").select("*")
    .eq("id", str(formData, "point_id")).eq("meeting_id", id).single();
  if (!point || point.status === "accepted") return;
  const { data: last } = await sb.from("agenda_items").select("position")
    .eq("meeting_id", id).order("position", { ascending: false }).limit(1).maybeSingle();
  const firstLine = point.point.split("\n")[0];
  const title = firstLine.length > 120 ? `${firstLine.slice(0, 117)}…` : firstLine;
  const { data: item } = await sb.from("agenda_items").insert({
    meeting_id: id, title, details: point.point === title ? null : point.point,
    source: "teacher", raised_by: point.staff_id, position: (last?.position ?? 0) + 10,
  }).select().single();
  await sb.from("teacher_points").update({ status: "accepted", agenda_item_id: item?.id }).eq("id", point.id);
  refresh(id);
}

export async function setPointStatus(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  const status = str(formData, "status") === "declined" ? "declined" : "pending";
  const { data: point } = await db().from("teacher_points").select("*")
    .eq("id", str(formData, "point_id")).eq("meeting_id", id).single();
  if (!point) return;
  if (point.agenda_item_id) await db().from("agenda_items").delete().eq("id", point.agenda_item_id);
  await db().from("teacher_points").update({ status, agenda_item_id: null }).eq("id", point.id);
  refresh(id);
}

// ---------------------------------------------------------------------------
// Invitees and emails
// ---------------------------------------------------------------------------
export async function saveInvitees(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  const chosen = new Set(formData.getAll("staff_id").map(String));
  const sb = db();
  const { data: current } = await sb.from("meeting_invitees").select("staff_id").eq("meeting_id", id);
  const have = new Set((current ?? []).map((r) => r.staff_id as string));
  const toAdd = [...chosen].filter((s) => !have.has(s));
  const toRemove = [...have].filter((s) => !chosen.has(s));
  if (toAdd.length) {
    // only staff from this department
    const { data: valid } = await sb.from("staff").select("id").in("id", toAdd).eq("department_id", meeting.department_id);
    if (valid?.length) await sb.from("meeting_invitees").insert(valid.map((v) => ({ meeting_id: id, staff_id: v.id })));
  }
  if (toRemove.length) await sb.from("meeting_invitees").delete().eq("meeting_id", id).in("staff_id", toRemove);
  refresh(id);
}

export async function sendInvites(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  const bundle = await loadBundle(meeting);
  const isUpdate = !!meeting.invites_sent_at;

  const result = await sendAll(
    bundle.invitees.filter((i) => i.staff.active).map((i) => {
      const mail = inviteEmail({
        name: i.staff.name, meeting, agenda: bundle.agenda, link: appUrl(`/m/${i.token}`), isUpdate,
      });
      return { ...mail, to: i.staff.email, meetingId: id, staffId: i.staff.id, kind: isUpdate ? "update" as const : "invite" as const };
    }),
  );

  // Only count the invites as sent if at least one email actually went out.
  if (result.sent > 0) {
    await db().from("meetings").update({
      invites_sent_at: new Date().toISOString(),
      status: meeting.status === "draft" ? "scheduled" : meeting.status,
    }).eq("id", id);
  }
  refresh(id);
  redirect(`/meetings/${id}?sent=${result.sent}&failed=${encodeURIComponent(result.failed.join(", "))}`);
}

// ---------------------------------------------------------------------------
// During / after the meeting
// ---------------------------------------------------------------------------
/**
 * The conduct page is one form, so nothing typed is lost: every button saves
 * attendance and minutes first, then does its own extra step (named by the
 * button's name/value).
 */
export async function saveConduct(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  const sb = db();
  const updates: PromiseLike<unknown>[] = [];

  for (const [key, value] of formData.entries()) {
    const v = String(value);
    if (key.startsWith("att_")) {
      updates.push(sb.from("meeting_invitees").update({ attendance: v || null })
        .eq("meeting_id", id).eq("staff_id", key.slice(4)));
    } else if (key.startsWith("disc_")) {
      updates.push(sb.from("agenda_items").update({ discussion: v.trim() || null }).eq("id", key.slice(5)).eq("meeting_id", id));
    } else if (key.startsWith("dec_")) {
      updates.push(sb.from("agenda_items").update({ decision: v.trim() || null }).eq("id", key.slice(4)).eq("meeting_id", id));
    }
  }
  updates.push(sb.from("meetings").update({
    general_notes: optStr(formData, "general_notes"),
    status: meeting.status === "draft" || meeting.status === "scheduled" ? "held" : meeting.status,
  }).eq("id", id));
  await Promise.all(updates);

  const intent = str(formData, "intent");
  let anchor = "";

  if (intent === "add_action") {
    const description = str(formData, "new_description");
    if (description) {
      const owner = str(formData, "new_owner");
      await sb.from("action_items").insert({
        meeting_id: id,
        description,
        agenda_item_id: optStr(formData, "new_agenda_item_id"),
        owner_staff_id: owner && owner !== "__all" ? owner : null,
        owner_label: owner === "__all" ? "All teachers" : null,
        due_date: optStr(formData, "new_due_date"),
      });
    }
    anchor = "#actions";
  } else if (intent.startsWith("delete_action:")) {
    await sb.from("action_items").delete().eq("id", intent.split(":")[1]).eq("meeting_id", id);
    anchor = "#actions";
  } else if (intent.startsWith("action_open:") || intent.startsWith("action_done:")) {
    const [kind, actionId] = intent.split(":");
    // Allowed for this meeting's items and for open items from earlier meetings of the department
    const { data: item } = await sb.from("action_items")
      .select("id, meeting:meetings!inner(department_id)").eq("id", actionId).single();
    const dept = (item?.meeting as unknown as { department_id: string } | null)?.department_id;
    if (item && dept === meeting.department_id) {
      const done = kind === "action_done";
      await sb.from("action_items").update({
        status: done ? "done" : "open", closed_at: done ? new Date().toISOString() : null,
      }).eq("id", item.id);
    }
    anchor = "#actions";
  }

  refresh(id);
  redirect(`/meetings/${id}/conduct?saved=1${anchor}`);
}

// ---------------------------------------------------------------------------
// Finalise, reopen, signed copy
// ---------------------------------------------------------------------------
export async function finaliseMeeting(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  assertOpen(meeting);
  const sb = db();
  await sb.from("meetings").update({ status: "finalised", finalised_at: new Date().toISOString() }).eq("id", id);

  let query = "";
  if (formData.get("email_minutes") === "on") {
    const bundle = await loadBundle({ ...meeting, status: "finalised" });
    const result = await sendAll(
      bundle.invitees.filter((i) => i.staff.active).map((i) => ({
        ...minutesEmail({ name: i.staff.name, meeting, link: appUrl(`/m/${i.token}`) }),
        to: i.staff.email, meetingId: id, staffId: i.staff.id, kind: "minutes" as const,
      })),
    );
    query = `?minutes_sent=${result.sent}&failed=${encodeURIComponent(result.failed.join(", "))}`;
  }
  refresh(id);
  redirect(`/meetings/${id}${query}`);
}

export async function reopenMeeting(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  if (meeting.status === "signed") throw new Error("A signed meeting cannot be reopened. Remove the signed copy first.");
  await db().from("meetings").update({ status: "held", finalised_at: null }).eq("id", id);
  // Teachers re-acknowledge the corrected minutes
  await db().from("meeting_invitees").update({ acknowledged_at: null }).eq("meeting_id", id);
  refresh(id);
}

export async function uploadSignedCopy(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  if (meeting.status !== "finalised" && meeting.status !== "signed") {
    throw new Error("Finalise the minutes before uploading the signed copy.");
  }
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return;
  const ext = (file.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${meeting.department_id}/${id}-${Date.now()}.${ext}`;
  const { error } = await db().storage.from("signed-copies").upload(path, file, {
    contentType: file.type || "application/octet-stream",
  });
  if (error) throw new Error(error.message);
  if (meeting.signed_copy_path) await db().storage.from("signed-copies").remove([meeting.signed_copy_path]);
  await db().from("meetings").update({ signed_copy_path: path, status: "signed" }).eq("id", id);
  refresh(id);
}

export async function removeSignedCopy(formData: FormData) {
  const id = str(formData, "meeting_id");
  const { meeting } = await requireEditableMeeting(id);
  if (meeting.signed_copy_path) await db().storage.from("signed-copies").remove([meeting.signed_copy_path]);
  await db().from("meetings").update({ signed_copy_path: null, status: "finalised" }).eq("id", id);
  refresh(id);
}
