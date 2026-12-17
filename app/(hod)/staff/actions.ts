"use server";

import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";

async function requireHod() {
  const user = await requireStaff();
  if (user.role !== "hod") throw new Error("Only a HOD can manage staff.");
  return user;
}

export async function addStaff(formData: FormData) {
  const user = await requireHod();
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const designation = String(formData.get("designation") ?? "").trim() || null;
  if (!name || !email) return;
  const { error } = await db().from("staff").insert({
    department_id: user.department_id, name, email, designation, role: "teacher",
  });
  if (error) throw new Error(error.code === "23505" ? `${email} is already in the staff list.` : error.message);
  revalidatePath("/staff");
}

export async function updateStaff(formData: FormData) {
  const user = await requireHod();
  const id = String(formData.get("id"));
  await db().from("staff").update({
    name: String(formData.get("name") ?? "").trim(),
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    designation: String(formData.get("designation") ?? "").trim() || null,
  }).eq("id", id).eq("department_id", user.department_id);
  revalidatePath("/staff");
}

export async function setStaffActive(formData: FormData) {
  const user = await requireHod();
  const id = String(formData.get("id"));
  if (id === user.id) return; // a HOD cannot deactivate themselves
  await db().from("staff").update({ active: formData.get("active") === "true" })
    .eq("id", id).eq("department_id", user.department_id);
  revalidatePath("/staff");
}
