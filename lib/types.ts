export type Role = "teacher" | "hod" | "principal";
export type MeetingStatus = "draft" | "scheduled" | "held" | "finalised" | "signed";
export type Attendance = "present" | "absent" | "leave";

export interface Department {
  id: string;
  name: string;
}

export interface Staff {
  id: string;
  department_id: string;
  name: string;
  email: string;
  designation: string | null;
  role: Role;
  active: boolean;
}

export interface Meeting {
  id: string;
  department_id: string;
  title: string;
  meeting_date: string; // YYYY-MM-DD (IST)
  start_time: string; // HH:MM:SS (IST)
  duration_min: number;
  venue: string | null;
  points_deadline: string | null;
  status: MeetingStatus;
  general_notes: string | null;
  created_by: string | null;
  invites_sent_at: string | null;
  reminder_sent_at: string | null;
  finalised_at: string | null;
  signed_copy_path: string | null;
  created_at: string;
}

export interface Invitee {
  meeting_id: string;
  staff_id: string;
  token: string;
  token_expires_at: string | null;
  attendance: Attendance | null;
  acknowledged_at: string | null;
  last_viewed_at: string | null;
  staff: Staff;
}

export interface AgendaItem {
  id: string;
  meeting_id: string;
  position: number;
  title: string;
  details: string | null;
  duration_min: number | null;
  source: "hod" | "teacher" | "carried";
  raised_by: string | null;
  discussion: string | null;
  decision: string | null;
}

export interface TeacherPoint {
  id: string;
  meeting_id: string;
  staff_id: string;
  point: string;
  status: "pending" | "accepted" | "declined";
  agenda_item_id: string | null;
  created_at: string;
}

export interface ActionItem {
  id: string;
  meeting_id: string;
  agenda_item_id: string | null;
  description: string;
  owner_staff_id: string | null;
  owner_label: string | null;
  due_date: string | null;
  status: "open" | "done";
  closed_at: string | null;
}

export const STATUS_LABEL: Record<MeetingStatus, string> = {
  draft: "Draft",
  scheduled: "Invites sent",
  held: "Held — minutes in progress",
  finalised: "Minutes final",
  signed: "Signed copy filed",
};
