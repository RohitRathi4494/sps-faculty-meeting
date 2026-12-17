import "server-only";
import { db } from "./supabase/admin";
import type {
  ActionItem, AgendaItem, Department, Invitee, Meeting, Staff, TeacherPoint,
} from "./types";

export interface MeetingBundle {
  meeting: Meeting;
  department: Department;
  invitees: Invitee[];
  agenda: AgendaItem[];
  points: (TeacherPoint & { staff: Staff })[];
  actions: ActionItem[];
  /** Open action items from this department's earlier meetings. */
  carried: (ActionItem & { meeting: Pick<Meeting, "id" | "title" | "meeting_date"> })[];
  staffById: Map<string, Staff>;
}

export async function loadBundle(meeting: Meeting): Promise<MeetingBundle> {
  const sb = db();
  const [dept, inv, agenda, points, actions, carried, deptStaff] = await Promise.all([
    sb.from("departments").select("*").eq("id", meeting.department_id).single(),
    sb.from("meeting_invitees").select("*, staff(*)").eq("meeting_id", meeting.id),
    sb.from("agenda_items").select("*").eq("meeting_id", meeting.id).order("position").order("created_at"),
    sb.from("teacher_points").select("*, staff(*)").eq("meeting_id", meeting.id).order("created_at"),
    sb.from("action_items").select("*").eq("meeting_id", meeting.id).order("created_at"),
    sb.from("action_items")
      .select("*, meeting:meetings!inner(id, title, meeting_date, department_id)")
      .eq("status", "open")
      .eq("meeting.department_id", meeting.department_id)
      .lt("meeting.meeting_date", meeting.meeting_date)
      .order("created_at"),
    sb.from("staff").select("*").eq("department_id", meeting.department_id),
  ]);

  const invitees = ((inv.data ?? []) as Invitee[]).sort((a, b) =>
    roleRank(a.staff.role) - roleRank(b.staff.role) || a.staff.name.localeCompare(b.staff.name),
  );
  const staffById = new Map<string, Staff>();
  for (const s of (deptStaff.data ?? []) as Staff[]) staffById.set(s.id, s);
  for (const i of invitees) staffById.set(i.staff.id, i.staff);

  return {
    meeting,
    department: dept.data as Department,
    invitees,
    agenda: (agenda.data ?? []) as AgendaItem[],
    points: (points.data ?? []) as MeetingBundle["points"],
    actions: (actions.data ?? []) as ActionItem[],
    carried: (carried.data ?? []) as MeetingBundle["carried"],
    staffById,
  };
}

function roleRank(r: Staff["role"]) {
  return r === "principal" ? 0 : r === "hod" ? 1 : 2;
}

export { ownerName } from "./format";

export function appUrl(path: string) {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
  return `${base}${path}`;
}

/** Default agenda for new meetings — one item per line: "Title | minutes". */
export const DEFAULT_AGENDA = [
  "Welcome and opening remarks | 5",
  "Review of pending action items from the last meeting | 10",
  "Syllabus completion update | 15",
  "Mode of assessment | 15",
  "Points raised by teachers | 15",
  "Any other business | 10",
].join("\n");
