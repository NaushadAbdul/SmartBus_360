-- Combined Idempotent Migration Script
-- Run in Supabase Dashboard -> SQL Editor

-- =============================================================================
-- Smart College Barcode-Based Automated Attendance Management System
-- Migration 001: Core Relational Schema, Constraints, Indexes, Functions
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Helper trigger function for automatic updated_at
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 1. PROFILES (linked to auth.users)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('ADMIN', 'STAFF', 'STUDENT')),
  staff_permissions JSONB NOT NULL DEFAULT '{
    "can_scan": true,
    "can_view_attendance": true,
    "can_correct_attendance": false,
    "can_view_reports": false
  }'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- 2. DEPARTMENTS
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT UNIQUE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. ACADEMIC YEARS
CREATE TABLE IF NOT EXISTS public.academic_years (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT UNIQUE NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT chk_academic_year_dates CHECK (end_date > start_date)
);

CREATE OR REPLACE TRIGGER trg_academic_years_updated_at
  BEFORE UPDATE ON public.academic_years
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Ensure at most one current academic year
CREATE UNIQUE INDEX IF NOT EXISTS uq_academic_years_current
  ON public.academic_years(is_current) WHERE is_current = true;

-- 4. ACADEMIC CALENDAR
CREATE TABLE IF NOT EXISTS public.academic_calendar (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE CASCADE,
  calendar_date DATE NOT NULL,
  day_type TEXT NOT NULL CHECK (
    day_type IN (
      'WORKING',
      'WEEKLY_HOLIDAY',
      'PUBLIC_HOLIDAY',
      'COLLEGE_HOLIDAY',
      'EXAM',
      'SPECIAL_WORKING'
    )
  ),
  title TEXT,
  notes TEXT,
  is_finalized BOOLEAN NOT NULL DEFAULT false,
  finalized_at TIMESTAMPTZ,
  finalized_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_academic_calendar_year_date UNIQUE (academic_year_id, calendar_date)
);

CREATE OR REPLACE TRIGGER trg_academic_calendar_updated_at
  BEFORE UPDATE ON public.academic_calendar
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_academic_calendar_date
  ON public.academic_calendar(calendar_date);

-- 5. ATTENDANCE SESSIONS
CREATE TABLE IF NOT EXISTS public.attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  start_time TIME,
  end_time TIME,
  is_active BOOLEAN NOT NULL DEFAULT true,
  is_default BOOLEAN NOT NULL DEFAULT false,
  sort_order INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. STUDENTS
CREATE TABLE IF NOT EXISTS public.students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
  student_id TEXT UNIQUE NOT NULL,
  full_name TEXT NOT NULL,
  roll_number TEXT UNIQUE NOT NULL,
  email TEXT UNIQUE NOT NULL,
  phone TEXT NOT NULL,
  photo_url TEXT,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  academic_year_id UUID NOT NULL REFERENCES public.academic_years(id) ON DELETE RESTRICT,
  year SMALLINT NOT NULL CHECK (year BETWEEN 1 AND 6),
  semester SMALLINT NOT NULL CHECK (semester BETWEEN 1 AND 12),
  section TEXT NOT NULL,
  date_of_birth DATE,
  admission_year INT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (
    status IN ('ACTIVE', 'INACTIVE', 'GRADUATED', 'SUSPENDED')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE TRIGGER trg_students_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_students_department ON public.students(department_id);
CREATE INDEX IF NOT EXISTS idx_students_status ON public.students(status);
CREATE INDEX IF NOT EXISTS idx_students_year_section ON public.students(year, section);
CREATE INDEX IF NOT EXISTS idx_students_user_id ON public.students(user_id);

-- 7. BARCODES
CREATE TABLE IF NOT EXISTS public.barcodes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  barcode_value TEXT UNIQUE NOT NULL,
  barcode_format TEXT NOT NULL DEFAULT 'CODE128' CHECK (barcode_format = 'CODE128'),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_barcode_per_student
  ON public.barcodes(student_id) WHERE status = 'ACTIVE';
CREATE INDEX IF NOT EXISTS idx_barcodes_value ON public.barcodes(barcode_value);

-- 8. ATTENDANCE
CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  session_id UUID NOT NULL REFERENCES public.attendance_sessions(id) ON DELETE RESTRICT,
  status TEXT NOT NULL CHECK (status IN ('PRESENT', 'ABSENT')),
  marked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  marked_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source TEXT NOT NULL DEFAULT 'BARCODE_SCAN' CHECK (
    source IN ('BARCODE_SCAN', 'MANUAL_ADMIN', 'FINALIZATION')
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_attendance_student_date_session UNIQUE (student_id, attendance_date, session_id)
);

CREATE OR REPLACE TRIGGER trg_attendance_updated_at
  BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_attendance_date ON public.attendance(attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_student_date ON public.attendance(student_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_attendance_session ON public.attendance(session_id);

-- 9. SCAN LOGS
CREATE TABLE IF NOT EXISTS public.scan_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  barcode_value TEXT NOT NULL,
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  session_id UUID REFERENCES public.attendance_sessions(id) ON DELETE SET NULL,
  attendance_date DATE,
  scanned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  scanned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  result TEXT NOT NULL CHECK (
    result IN (
      'SUCCESS',
      'DUPLICATE',
      'INVALID_BARCODE',
      'STUDENT_INACTIVE',
      'NOT_FOUND',
      'SESSION_INACTIVE',
      'UNAUTHORIZED',
      'RATE_LIMITED',
      'ERROR'
    )
  ),
  failure_reason TEXT,
  scan_source TEXT NOT NULL DEFAULT 'CAMERA'
);

CREATE INDEX IF NOT EXISTS idx_scan_logs_scanned_at ON public.scan_logs(scanned_at DESC);
CREATE INDEX IF NOT EXISTS idx_scan_logs_student_id ON public.scan_logs(student_id);

-- 10. ATTENDANCE AUDIT LOGS
CREATE TABLE IF NOT EXISTS public.attendance_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  attendance_id UUID REFERENCES public.attendance(id) ON DELETE SET NULL,
  student_id UUID NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  session_id UUID REFERENCES public.attendance_sessions(id) ON DELETE SET NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL,
  changed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  change_reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_student ON public.attendance_audit_logs(student_id, attendance_date);

-- 11. COLLEGE SETTINGS
CREATE TABLE IF NOT EXISTS public.college_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  college_name TEXT NOT NULL DEFAULT 'Smart College of Engineering & Technology',
  college_short_name TEXT NOT NULL DEFAULT 'SCET',
  college_address TEXT DEFAULT 'Academic Campus, India',
  logo_url TEXT,
  timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  session_mode TEXT NOT NULL DEFAULT 'SINGLE' CHECK (session_mode IN ('SINGLE', 'MULTI')),
  weekly_holidays INT[] NOT NULL DEFAULT ARRAY[0],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE TRIGGER trg_college_settings_updated_at
  BEFORE UPDATE ON public.college_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- =============================================================================
-- TRANSACTIONAL ATTENDANCE SCAN FUNCTION
-- Ensures race-free duplicate detection and unified scan logging.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.record_barcode_attendance(
  p_barcode_value TEXT,
  p_session_id UUID,
  p_scanned_by UUID,
  p_attendance_date DATE,
  p_scan_source TEXT DEFAULT 'CAMERA'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_barcode RECORD;
  v_student RECORD;
  v_session RECORD;
  v_existing RECORD;
  v_inserted RECORD;
  v_now TIMESTAMPTZ := now();
BEGIN
  -- 1. Verify session exists and is active
  SELECT id, code, name, is_active INTO v_session
  FROM public.attendance_sessions
  WHERE id = p_session_id;

  IF NOT FOUND OR NOT v_session.is_active THEN
    INSERT INTO public.scan_logs (barcode_value, session_id, attendance_date, scanned_by, result, failure_reason, scan_source)
    VALUES (p_barcode_value, p_session_id, p_attendance_date, p_scanned_by, 'SESSION_INACTIVE', 'Selected attendance session is invalid or inactive', p_scan_source);

    RETURN jsonb_build_object(
      'ok', false,
      'code', 'SESSION_INACTIVE',
      'message', 'Selected attendance session is invalid or inactive.'
    );
  END IF;

  -- 2. Lookup barcode
  SELECT b.id, b.student_id, b.barcode_value, b.status
  INTO v_barcode
  FROM public.barcodes b
  WHERE b.barcode_value = trim(p_barcode_value)
  LIMIT 1;

  IF NOT FOUND THEN
    INSERT INTO public.scan_logs (barcode_value, session_id, attendance_date, scanned_by, result, failure_reason, scan_source)
    VALUES (p_barcode_value, p_session_id, p_attendance_date, p_scanned_by, 'NOT_FOUND', 'Barcode not registered', p_scan_source);

    RETURN jsonb_build_object(
      'ok', false,
      'code', 'NOT_FOUND',
      'message', 'Student not found for this barcode.'
    );
  END IF;

  IF v_barcode.status <> 'ACTIVE' THEN
    INSERT INTO public.scan_logs (barcode_value, student_id, session_id, attendance_date, scanned_by, result, failure_reason, scan_source)
    VALUES (p_barcode_value, v_barcode.student_id, p_session_id, p_attendance_date, p_scanned_by, 'INVALID_BARCODE', 'Barcode has been revoked', p_scan_source);

    RETURN jsonb_build_object(
      'ok', false,
      'code', 'INVALID_BARCODE',
      'message', 'This barcode has been revoked or invalidated.'
    );
  END IF;

  -- 3. Lookup student with department
  SELECT
    s.id, s.student_id, s.full_name, s.roll_number, s.photo_url,
    s.year, s.semester, s.section, s.status,
    d.code AS department_code, d.name AS department_name
  INTO v_student
  FROM public.students s
  JOIN public.departments d ON d.id = s.department_id
  WHERE s.id = v_barcode.student_id;

  IF NOT FOUND THEN
    INSERT INTO public.scan_logs (barcode_value, session_id, attendance_date, scanned_by, result, failure_reason, scan_source)
    VALUES (p_barcode_value, p_session_id, p_attendance_date, p_scanned_by, 'NOT_FOUND', 'Linked student missing', p_scan_source);

    RETURN jsonb_build_object(
      'ok', false,
      'code', 'NOT_FOUND',
      'message', 'Student record not found.'
    );
  END IF;

  IF v_student.status <> 'ACTIVE' THEN
    INSERT INTO public.scan_logs (barcode_value, student_id, session_id, attendance_date, scanned_by, result, failure_reason, scan_source)
    VALUES (p_barcode_value, v_student.id, p_session_id, p_attendance_date, p_scanned_by, 'STUDENT_INACTIVE', 'Student status is ' || v_student.status, p_scan_source);

    RETURN jsonb_build_object(
      'ok', false,
      'code', 'STUDENT_INACTIVE',
      'message', 'Student is inactive (' || v_student.status || '). Attendance cannot be recorded.',
      'student', jsonb_build_object(
        'id', v_student.id,
        'student_id', v_student.student_id,
        'full_name', v_student.full_name,
        'roll_number', v_student.roll_number,
        'photo_url', v_student.photo_url,
        'department_code', v_student.department_code,
        'department_name', v_student.department_name,
        'year', v_student.year,
        'semester', v_student.semester,
        'section', v_student.section,
        'status', v_student.status
      )
    );
  END IF;

  -- 4. Atomic insert with duplicate protection
  INSERT INTO public.attendance (
    student_id, attendance_date, session_id, status, marked_by, marked_at, source
  )
  VALUES (
    v_student.id, p_attendance_date, p_session_id, 'PRESENT', p_scanned_by, v_now, 'BARCODE_SCAN'
  )
  ON CONFLICT (student_id, attendance_date, session_id) DO NOTHING
  RETURNING id, marked_at, status INTO v_inserted;

  IF NOT FOUND THEN
    SELECT id, marked_at, status INTO v_existing
    FROM public.attendance
    WHERE student_id = v_student.id
      AND attendance_date = p_attendance_date
      AND session_id = p_session_id;

    INSERT INTO public.scan_logs (barcode_value, student_id, session_id, attendance_date, scanned_by, result, failure_reason, scan_source)
    VALUES (p_barcode_value, v_student.id, p_session_id, p_attendance_date, p_scanned_by, 'DUPLICATE', 'Already marked for this date and session', p_scan_source);

    RETURN jsonb_build_object(
      'ok', false,
      'code', 'DUPLICATE',
      'message', 'ALREADY MARKED PRESENT',
      'attendance', jsonb_build_object(
        'id', v_existing.id,
        'attendance_date', p_attendance_date,
        'marked_at', v_existing.marked_at,
        'status', v_existing.status,
        'session_name', v_session.name
      ),
      'student', jsonb_build_object(
        'id', v_student.id,
        'student_id', v_student.student_id,
        'full_name', v_student.full_name,
        'roll_number', v_student.roll_number,
        'photo_url', v_student.photo_url,
        'department_code', v_student.department_code,
        'department_name', v_student.department_name,
        'year', v_student.year,
        'semester', v_student.semester,
        'section', v_student.section,
        'status', v_student.status
      )
    );
  END IF;

  -- 5. Log successful scan
  INSERT INTO public.scan_logs (barcode_value, student_id, session_id, attendance_date, scanned_by, result, scan_source)
  VALUES (p_barcode_value, v_student.id, p_session_id, p_attendance_date, p_scanned_by, 'SUCCESS', p_scan_source);

  RETURN jsonb_build_object(
    'ok', true,
    'code', 'SUCCESS',
    'message', 'Attendance marked PRESENT',
    'attendance', jsonb_build_object(
      'id', v_inserted.id,
      'attendance_date', p_attendance_date,
      'marked_at', v_inserted.marked_at,
      'status', v_inserted.status,
      'session_name', v_session.name
    ),
    'student', jsonb_build_object(
      'id', v_student.id,
      'student_id', v_student.student_id,
      'full_name', v_student.full_name,
      'roll_number', v_student.roll_number,
      'photo_url', v_student.photo_url,
      'department_code', v_student.department_code,
      'department_name', v_student.department_name,
      'year', v_student.year,
      'semester', v_student.semester,
      'section', v_student.section,
      'status', v_student.status
    )
  );
END;
$$;

-- =============================================================================
-- Migration 002: Row Level Security (RLS) Policies & Storage Bucket
-- =============================================================================

-- Ensure PostgreSQL role privileges are granted (RLS enforces per-row access for authenticated)
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

-- Security helper functions (SECURITY DEFINER avoids infinite recursion in RLS)
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() AND is_active = true LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'ADMIN' AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.has_staff_permission(p_perm TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid()
      AND is_active = true
      AND (
        role = 'ADMIN'
        OR (
          role = 'STAFF'
          AND COALESCE((staff_permissions ->> p_perm)::boolean, false) = true
        )
      )
  );
$$;

-- Enable RLS on all tables
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_years ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.academic_calendar ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.barcodes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scan_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.college_settings ENABLE ROW LEVEL SECURITY;

-- PROFILES
DROP POLICY IF EXISTS profiles_select_own_or_admin ON public.profiles;
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_admin_all ON public.profiles;
CREATE POLICY profiles_admin_all ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- DEPARTMENTS (readable by all authenticated users; writable by admin)
DROP POLICY IF EXISTS departments_select_auth ON public.departments;
CREATE POLICY departments_select_auth ON public.departments
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS departments_admin_write ON public.departments;
CREATE POLICY departments_admin_write ON public.departments
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ACADEMIC YEARS
DROP POLICY IF EXISTS academic_years_select_auth ON public.academic_years;
CREATE POLICY academic_years_select_auth ON public.academic_years
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS academic_years_admin_write ON public.academic_years;
CREATE POLICY academic_years_admin_write ON public.academic_years
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ACADEMIC CALENDAR
DROP POLICY IF EXISTS academic_calendar_select_auth ON public.academic_calendar;
CREATE POLICY academic_calendar_select_auth ON public.academic_calendar
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS academic_calendar_admin_write ON public.academic_calendar;
CREATE POLICY academic_calendar_admin_write ON public.academic_calendar
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ATTENDANCE SESSIONS
DROP POLICY IF EXISTS attendance_sessions_select_auth ON public.attendance_sessions;
CREATE POLICY attendance_sessions_select_auth ON public.attendance_sessions
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS attendance_sessions_admin_write ON public.attendance_sessions;
CREATE POLICY attendance_sessions_admin_write ON public.attendance_sessions
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- STUDENTS
DROP POLICY IF EXISTS students_select_policy ON public.students;
CREATE POLICY students_select_policy ON public.students
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR public.has_staff_permission('can_view_attendance')
    OR public.has_staff_permission('can_scan')
  );

DROP POLICY IF EXISTS students_admin_insert ON public.students;
CREATE POLICY students_admin_insert ON public.students
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS students_admin_update ON public.students;
CREATE POLICY students_admin_update ON public.students
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS students_admin_delete ON public.students;
CREATE POLICY students_admin_delete ON public.students
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- BARCODES (Students can read ONLY their own barcode; never insert/modify)
DROP POLICY IF EXISTS barcodes_select_policy ON public.barcodes;
CREATE POLICY barcodes_select_policy ON public.barcodes
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = barcodes.student_id AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS barcodes_admin_write ON public.barcodes;
CREATE POLICY barcodes_admin_write ON public.barcodes
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ATTENDANCE (Students read ONLY own; Staff with permission read; Admin/server write)
DROP POLICY IF EXISTS attendance_select_policy ON public.attendance;
CREATE POLICY attendance_select_policy ON public.attendance
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_staff_permission('can_view_attendance')
    OR EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = attendance.student_id AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS attendance_admin_write ON public.attendance;
CREATE POLICY attendance_admin_write ON public.attendance
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- SCAN LOGS (Admin and authorized staff only)
DROP POLICY IF EXISTS scan_logs_select_policy ON public.scan_logs;
CREATE POLICY scan_logs_select_policy ON public.scan_logs
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_staff_permission('can_view_attendance')
  );

DROP POLICY IF EXISTS scan_logs_admin_insert ON public.scan_logs;
CREATE POLICY scan_logs_admin_insert ON public.scan_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR public.has_staff_permission('can_scan'));

-- ATTENDANCE AUDIT LOGS (Admin read/write; staff with correction permission can read)
DROP POLICY IF EXISTS audit_logs_select_policy ON public.attendance_audit_logs;
CREATE POLICY audit_logs_select_policy ON public.attendance_audit_logs
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_staff_permission('can_correct_attendance')
  );

DROP POLICY IF EXISTS audit_logs_admin_insert ON public.attendance_audit_logs;
CREATE POLICY audit_logs_admin_insert ON public.attendance_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR public.has_staff_permission('can_correct_attendance'));

-- COLLEGE SETTINGS
DROP POLICY IF EXISTS college_settings_select_auth ON public.college_settings;
CREATE POLICY college_settings_select_auth ON public.college_settings
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS college_settings_admin_write ON public.college_settings;
CREATE POLICY college_settings_admin_write ON public.college_settings
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- =============================================================================
-- STORAGE BUCKET FOR STUDENT PHOTOGRAPHS & COLLEGE LOGO
-- =============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('student-photos', 'student-photos', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS storage_student_photos_read ON storage.objects;
CREATE POLICY storage_student_photos_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'student-photos');

DROP POLICY IF EXISTS storage_student_photos_admin_write ON storage.objects;
CREATE POLICY storage_student_photos_admin_write ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'student-photos' AND public.is_admin());

DROP POLICY IF EXISTS storage_student_photos_admin_update ON storage.objects;
CREATE POLICY storage_student_photos_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'student-photos' AND public.is_admin());

DROP POLICY IF EXISTS storage_student_photos_admin_delete ON storage.objects;
CREATE POLICY storage_student_photos_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'student-photos' AND public.is_admin());

-- =============================================================================
-- Migration 003: Default Institutional Seed Data
-- =============================================================================

INSERT INTO public.college_settings (
  college_name,
  college_short_name,
  college_address,
  timezone,
  session_mode,
  weekly_holidays
)
SELECT
  'Smart College of Engineering & Technology',
  'SCET',
  'Academic Campus, India',
  'Asia/Kolkata',
  'SINGLE',
  ARRAY[0]
WHERE NOT EXISTS (SELECT 1 FROM public.college_settings);

INSERT INTO public.departments (code, name) VALUES
  ('CSE', 'Computer Science & Engineering'),
  ('CSM', 'CSE (Artificial Intelligence & Machine Learning)'),
  ('CIC', 'CSE (IoT & Cyber Security including Blockchain)'),
  ('CSD', 'CSE (Data Science)'),
  ('CBA', 'CSE (Big Data Analytics)'),
  ('ECE', 'Electronics & Communication Engineering'),
  ('EEE', 'Electrical & Electronics Engineering'),
  ('MECH', 'Mechanical Engineering')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.academic_years (label, start_date, end_date, is_current) VALUES
  ('2026-2027', '2026-01-01', '2026-12-31', true)
ON CONFLICT (label) DO NOTHING;

INSERT INTO public.attendance_sessions (code, name, start_time, end_time, is_active, is_default, sort_order) VALUES
  ('DAILY', 'Daily Attendance', '08:30:00', '17:00:00', true, true, 1),
  ('MORNING', 'Morning Session', '08:30:00', '12:30:00', true, false, 2),
  ('AFTERNOON', 'Afternoon Session', '13:15:00', '17:00:00', true, false, 3)
ON CONFLICT (code) DO NOTHING;

