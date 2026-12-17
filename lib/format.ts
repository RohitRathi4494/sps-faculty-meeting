import type { ActionItem, Staff } from "./types";

export function ownerName(a: ActionItem, staffById: Map<string, Staff>) {
  if (a.owner_staff_id) return staffById.get(a.owner_staff_id)?.name ?? "—";
  return a.owner_label || "—";
}
