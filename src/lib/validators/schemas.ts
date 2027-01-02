import { z } from "zod";

export const STUDENT_ALLOWED_DOMAIN = "@amritasai.org.in";

export const uuidSchema = z.string().uuid("Invalid UUID identifier");

export function sanitizePostgrestTerm(value: string): string {
  return value.replace(/[,()\\]/g, "").trim();
}

export function isInstitutionalStudentEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(STUDENT_ALLOWED_DOMAIN);
}

export const studentCreateSchema = z.object({
  full_name: z.string().trim().min(2, "Full name is required").max(120),
  student_id: z
    .string()
    .trim()
    .min(3, "Unique Student ID is required")
    .max(40)
    .regex(/^[A-Za-z0-9_-]+$/, "Student ID can only use letters, numbers, - and _"),
  roll_number: z.string().trim().min(2, "Roll number is required").max(40),
  email: z
    .string()
    .trim()
    .email("Valid email address is required")
    .toLowerCase()
    .refine(
      (val) => isInstitutionalStudentEmail(val),
      `Only official ${STUDENT_ALLOWED_DOMAIN} college email addresses are allowed for students`
    ),
  phone: z
    .string()
    .trim()
    .min(7, "Phone number is required")
    .max(20),
  department_id: z.string().uuid("Valid department is required"),
  academic_year_id: z.string().uuid("Valid academic year is required"),
  year: z.coerce.number().int().min(1).max(6),
  semester: z.coerce.number().int().min(1).max(12),
  section: z.string().trim().min(1, "Section is required").max(10).toUpperCase(),
  date_of_birth: z.string().optional().nullable(),
  admission_year: z.coerce.number().int().min(2000).max(2100),
  status: z.enum(["ACTIVE", "INACTIVE", "GRADUATED", "SUSPENDED"]).default("ACTIVE"),
  bus_number: z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : v),
    z.coerce.number().int().min(1).max(33).nullable().optional()
  ),
  bus_route: z.string().trim().max(160).optional().nullable().or(z.literal("")),
  bus_stop: z.string().trim().max(120).optional().nullable().or(z.literal("")),
  photo_url: z.string().url().optional().nullable().or(z.literal("")),
  portal_password: z.string().min(6, "Portal password must be at least 6 characters").optional().or(z.literal("")),
  send_verification_email: z.boolean().optional().default(false),
});

export const studentUpdateSchema = studentCreateSchema
  .omit({ portal_password: true })
  .partial()
  .extend({
    full_name: z.string().trim().min(2).max(120).optional(),
  });

export const scanAttendanceSchema = z.object({
  barcode_value: z.string().trim().min(3, "Barcode value is required").max(80),
  session_id: z.string().uuid("Valid attendance session is required"),
  scan_source: z.enum(["CAMERA", "MANUAL_BARCODE", "MANUAL_STUDENT_ID"]).default("CAMERA"),
  lookup_by_student_id: z.boolean().optional().default(false),
  bus_id: z.string().uuid().optional().nullable().or(z.literal("")),
});

export const manualAttendanceSchema = z.object({
  student_id: z.string().uuid("Valid student UUID is required"),
  attendance_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD"),
  session_id: z.string().uuid("Valid session ID is required"),
  status: z.enum(["PRESENT", "ABSENT"]),
  reason: z.string().trim().min(3, "Audit reason is required").max(300),
});

export const calendarDaySchema = z.object({
  academic_year_id: z.string().uuid(),
  calendar_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  day_type: z.enum([
    "WORKING",
    "WEEKLY_HOLIDAY",
    "PUBLIC_HOLIDAY",
    "COLLEGE_HOLIDAY",
    "EXAM",
    "SPECIAL_WORKING",
  ]),
  title: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

export const finalizeDaySchema = z.object({
  academic_year_id: z.string().uuid(),
  calendar_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  session_id: z.string().uuid(),
});

export const staffCreateSchema = z.object({
  full_name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(6),
  role: z.enum(["STAFF", "DRIVER"]).optional().default("STAFF"),
  staff_permissions: z.object({
    can_scan: z.boolean(),
    can_view_attendance: z.boolean(),
    can_correct_attendance: z.boolean(),
    can_view_reports: z.boolean(),
    can_broadcast_bus: z.boolean().optional().default(false),
  }),
});

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const barcodeScheduleSchema = z.object({
  barcode_schedule_enabled: z.boolean().default(true),
  barcode_force_active: z.boolean().nullable().default(null),
  morning_start_time: z.string().regex(hhmmRegex, "Use HH:MM (24h) format"),
  morning_end_time: z.string().regex(hhmmRegex, "Use HH:MM (24h) format"),
  evening_start_time: z.string().regex(hhmmRegex, "Use HH:MM (24h) format"),
  evening_end_time: z.string().regex(hhmmRegex, "Use HH:MM (24h) format"),
});

export const collegeSettingsSchema = z.object({
  college_name: z.string().trim().min(3).max(160),
  college_short_name: z.string().trim().min(2).max(20),
  college_address: z.string().trim().max(240).optional().nullable(),
  logo_url: z
    .string()
    .trim()
    .refine(
      (v) => v === "" || /^https?:\/\//i.test(v) || /^\/[A-Za-z0-9._/-]+$/.test(v),
      "Invalid logo URL or asset path"
    )
    .optional()
    .nullable(),
  session_mode: z.enum(["SINGLE", "MULTI"]),
  weekly_holidays: z.array(z.number().int().min(0).max(6)),
  barcode_schedule_enabled: z.boolean().optional(),
  barcode_force_active: z.boolean().nullable().optional(),
  morning_start_time: z.string().regex(hhmmRegex).optional(),
  morning_end_time: z.string().regex(hhmmRegex).optional(),
  evening_start_time: z.string().regex(hhmmRegex).optional(),
  evening_end_time: z.string().regex(hhmmRegex).optional(),
});

export const busStopInputSchema = z.object({
  stop_name: z.string().trim().min(2, "Stop name is required").max(120),
  stop_order: z.coerce.number().int().min(1).max(100),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  scheduled_time: z.string().trim().max(30).optional().nullable(),
});

export const busCreateSchema = z.object({
  bus_number: z
    .string()
    .trim()
    .min(2, "Bus number is required")
    .max(32)
    .toUpperCase(),
  bus_code: z.coerce.number().int().min(1).max(99).optional().nullable(),
  route_name: z.string().trim().min(3, "Route name is required").max(160),
  vehicle_reg_no: z.string().trim().max(40).optional().nullable(),
  driver_name: z.string().trim().max(120).optional().nullable(),
  driver_phone: z.string().trim().max(25).optional().nullable(),
  driver_profile_id: z.string().uuid().optional().nullable().or(z.literal("")),
  capacity: z.coerce.number().int().min(1).max(120).optional().default(50),
  trip_status: z.enum(["IDLE", "ON_ROUTE", "REACHED", "MAINTENANCE"]).default("IDLE"),
  is_active: z.boolean().optional().default(true),
  stops: z.array(busStopInputSchema).max(50).optional().default([]),
});

export const busUpdateSchema = busCreateSchema.partial().extend({
  regenerate_device_key: z.boolean().optional(),
});

export const busLocationPingSchema = z.object({
  bus_id: z.string().uuid("Valid bus ID is required").optional(),
  bus_code: z.coerce.number().int().min(1).max(33).optional(),
  driver_phone: z.string().trim().max(25).optional().nullable(),
  route_name: z.string().trim().max(160).optional().nullable(),
  is_trip_start: z.boolean().optional().default(false),
  lat: z.coerce.number().min(-90).max(90),
  lng: z.coerce.number().min(-180).max(180),
  speed_kmh: z.coerce.number().min(0).max(200).optional().default(0),
  heading: z.coerce.number().min(0).max(360).optional().nullable(),
  accuracy_m: z.coerce.number().min(0).max(10000).optional().nullable(),
  trip_status: z.enum(["IDLE", "ON_ROUTE", "REACHED", "MAINTENANCE"]).optional(),
  source: z.enum(["DRIVER_GPS", "HARDWARE_GPS", "ADMIN_SIM"]).optional().default("DRIVER_GPS"),
});

export const busLocationBatchSchema = z.object({
  action: z.literal("BATCH_PING"),
  bus_id: z.string().uuid().optional(),
  bus_code: z.coerce.number().int().min(1).max(33).optional(),
  driver_phone: z.string().trim().max(25).optional().nullable(),
  route_name: z.string().trim().max(160).optional().nullable(),
  points: z
    .array(
      z.object({
        is_trip_start: z.boolean().optional().default(false),
        lat: z.coerce.number().min(-90).max(90),
        lng: z.coerce.number().min(-180).max(180),
        speed_kmh: z.coerce.number().min(0).max(200).optional().default(0),
        heading: z.coerce.number().min(0).max(360).optional().nullable(),
        accuracy_m: z.coerce.number().min(0).max(10000).optional().nullable(),
        recorded_at: z.string().min(10).max(60),
      })
    )
    .min(1)
    .max(250),
});
