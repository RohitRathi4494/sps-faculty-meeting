import { NextResponse } from "next/server";
import { getCurrentStaff, canViewDepartment } from "@/lib/auth";
import { db } from "@/lib/supabase/admin";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentStaff();
  if (!user) return new NextResponse("Sign in required", { status: 401 });
  const { data: m } = await db().from("meetings").select("department_id, signed_copy_path").eq("id", id).maybeSingle();
  if (!m || !canViewDepartment(user, m.department_id) || !m.signed_copy_path) {
    return new NextResponse("Not found", { status: 404 });
  }
  const { data, error } = await db().storage.from("signed-copies").createSignedUrl(m.signed_copy_path, 300);
  if (error || !data) return new NextResponse("Could not open file", { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
