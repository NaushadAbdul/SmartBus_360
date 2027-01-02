export type UserRole = "ADMIN" | "STAFF" | "STUDENT" | "DRIVER";

export interface StaffPermissions {
  can_scan: boolean;
  can_view_attendance: boolean;
  can_correct_attendance: boolean;
  can_view_reports: boolean;
  can_broadcast_bus?: boolean;
}

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  staff_permissions: StaffPermissions;
  is_active: boolean;
  active_device_token?: string | null;
  active_device_updated_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  created_at: string;
}

export interface AcademicYear {
  id: string;
  label: string;
  start_date: string;
  end_date: string;
  is_current: boolean;
  created_at: string;
  updated_at: string;
}

export type CalendarDayType =
  | "WORKING"
  | "WEEKLY_HOLIDAY"
  | "PUBLIC_HOLIDAY"
  | "COLLEGE_HOLIDAY"
  | "EXAM"
  | "SPECIAL_WORKING";

export interface AcademicCalendarDay {
  id: string;
  academic_year_id: string;
  calendar_date: string;
  day_type: CalendarDayType;
  title: string | null;
  notes: string | null;
  is_finalized: boolean;
  finalized_at: string | null;
  finalized_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceSession {
  id: string;
  code: string;
  name: string;
  start_time: string | null;
  end_time: string | null;
  is_active: boolean;
  is_default: boolean;
  sort_order: number;
  created_at: string;
}

export type StudentStatus = "ACTIVE" | "INACTIVE" | "GRADUATED" | "SUSPENDED";

export interface Student {
  id: string;
  user_id: string | null;
  student_id: string;
  full_name: string;
  roll_number: string;
  email: string;
  phone: string;
  photo_url: string | null;
  department_id: string;
  academic_year_id: string;
  year: number;
  semester: number;
  section: string;
  date_of_birth: string | null;
  admission_year: number;
  bus_number?: number | null;
  bus_route?: string | null;
  bus_stop?: string | null;
  status: StudentStatus;
  created_at: string;
  updated_at: string;
  department?: Department;
  academic_year?: AcademicYear;
  barcodes?: Barcode[];
}

export interface Barcode {
  id: string;
  student_id: string;
  barcode_value: string;
  barcode_format: "CODE128";
  status: "ACTIVE" | "REVOKED";
  created_at: string;
}

export interface AttendanceRecord {
  id: string;
  student_id: string;
  attendance_date: string;
  session_id: string;
  status: "PRESENT" | "ABSENT";
  marked_by: string | null;
  marked_at: string;
  source: "BARCODE_SCAN" | "MANUAL_ADMIN" | "FINALIZATION";
  created_at: string;
  updated_at: string;
}

export interface ScanLog {
  id: string;
  barcode_value: string;
  student_id: string | null;
  session_id: string | null;
  attendance_date: string | null;
  scanned_by: string | null;
  scanned_at: string;
  result:
    | "SUCCESS"
    | "DUPLICATE"
    | "INVALID_BARCODE"
    | "STUDENT_INACTIVE"
    | "NOT_FOUND"
    | "SESSION_INACTIVE"
    | "UNAUTHORIZED"
    | "RATE_LIMITED"
    | "ERROR";
  failure_reason: string | null;
  scan_source: string;
}

export interface AttendanceAuditLog {
  id: string;
  attendance_id: string | null;
  student_id: string;
  attendance_date: string;
  session_id: string | null;
  previous_status: string | null;
  new_status: string;
  changed_by: string | null;
  change_reason: string;
  created_at: string;
}

export interface CollegeSettings {
  id: string;
  college_name: string;
  college_short_name: string;
  college_address: string | null;
  logo_url: string | null;
  timezone: string;
  session_mode: "SINGLE" | "MULTI";
  weekly_holidays: number[];
  barcode_schedule_enabled?: boolean;
  barcode_force_active?: boolean | null;
  morning_start_time?: string;
  morning_end_time?: string;
  evening_start_time?: string;
  evening_end_time?: string;
  updated_at: string;
}

export type BusTripStatus = "IDLE" | "ON_ROUTE" | "REACHED" | "MAINTENANCE";

export interface BusStop {
  id: string;
  bus_id: string;
  stop_name: string;
  stop_order: number;
  lat: number;
  lng: number;
  scheduled_time: string | null;
  created_at: string;
}

export interface BusLiveLocation {
  bus_id: string;
  lat: number;
  lng: number;
  speed_kmh: number;
  heading: number | null;
  accuracy_m: number | null;
  source: "DRIVER_GPS" | "HARDWARE_GPS" | "ADMIN_SIM";
  updated_by: string | null;
  updated_at: string;
}

export interface Bus {
  id: string;
  bus_number: string;
  bus_code?: number | null;
  route_name: string;
  vehicle_reg_no: string | null;
  driver_name: string | null;
  driver_phone: string | null;
  driver_profile_id: string | null;
  capacity?: number;
  start_lat?: number | null;
  start_lng?: number | null;
  trip_started_at?: string | null;
  device_key?: string;
  trip_status: BusTripStatus;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BusTrailPoint {
  lat: number;
  lng: number;
  recorded_at: string;
}

export interface BusWithRelations extends Bus {
  stops: BusStop[];
  live_location: BusLiveLocation | null;
  boarded_count: number;
  recent_trail?: BusTrailPoint[];
}
