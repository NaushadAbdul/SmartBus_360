import { NextResponse } from "next/server";
import { z } from "zod";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const studentSelfUpdateSchema = z.object({
  full_name: z.string().trim().min(2, "Full name must be at least 2 characters").max(120),
  department_id: z.string().uuid("Valid branch / department is required"),
  year: z.coerce.number().int().min(1).max(6),
  semester: z.coerce.number().int().min(1).max(12),
  section: z.string().trim().min(1, "Section is required").max(10).toUpperCase(),
  phone: z.string().trim().min(7, "Valid phone number is required").max(20),
  date_of_birth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date of birth must be YYYY-MM-DD")
    .optional()
    .nullable()
    .or(z.literal("")),
  admission_year: z.coerce.number().int().min(2000).max(2100),
});

export async function PATCH(request: Request) {
  const auth = await requireApiRole(["STUDENT"]);
  if ("errorResponse" in auth) return auth.errorResponse;

  const body = await request.json().catch(() => null);
  const parsed = studentSelfUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const admin = createSupabaseAdminClient();
  const {
    full_name,
    department_id,
    year,
    semester,
    section,
    phone,
    date_of_birth,
    admission_year,
  } = parsed.data;

  // Verify department exists and is active
  const { data: dept } = await admin
    .from("departments")
    .select("id")
    .eq("id", department_id)
    .eq("is_active", true)
    .maybeSingle();

  if (!dept) {
    return NextResponse.json({ error: "Selected branch/department is invalid." }, { status: 400 });
  }

  // Scope strictly to the authenticated student's own user_id; photo_url/ID/roll/status/barcode remain admin-only
  const { data: updatedStudent, error } = await admin
    .from("students")
    .update({
      full_name,
      department_id,
      year,
      semester,
      section,
      phone,
      date_of_birth: date_of_birth ? date_of_birth : null,
      admission_year,
    })
    .eq("user_id", auth.profile.id)
    .select("*, department:departments(*), academic_year:academic_years(*)")
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!updatedStudent) {
    return NextResponse.json({ error: "Linked student record not found." }, { status: 404 });
  }

  await admin
    .from("profiles")
    .update({ full_name })
    .eq("id", auth.profile.id);

  return NextResponse.json({ student: updatedStudent });
}
