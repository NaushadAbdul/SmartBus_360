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
CREATE POLICY profiles_select_own_or_admin ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin());

CREATE POLICY profiles_admin_all ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- DEPARTMENTS (readable by all authenticated users; writable by admin)
CREATE POLICY departments_select_auth ON public.departments
  FOR SELECT TO authenticated USING (true);

CREATE POLICY departments_admin_write ON public.departments
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ACADEMIC YEARS
CREATE POLICY academic_years_select_auth ON public.academic_years
  FOR SELECT TO authenticated USING (true);

CREATE POLICY academic_years_admin_write ON public.academic_years
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ACADEMIC CALENDAR
CREATE POLICY academic_calendar_select_auth ON public.academic_calendar
  FOR SELECT TO authenticated USING (true);

CREATE POLICY academic_calendar_admin_write ON public.academic_calendar
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ATTENDANCE SESSIONS
CREATE POLICY attendance_sessions_select_auth ON public.attendance_sessions
  FOR SELECT TO authenticated USING (true);

CREATE POLICY attendance_sessions_admin_write ON public.attendance_sessions
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- STUDENTS
CREATE POLICY students_select_policy ON public.students
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_admin()
    OR public.has_staff_permission('can_view_attendance')
    OR public.has_staff_permission('can_scan')
  );

CREATE POLICY students_admin_insert ON public.students
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

CREATE POLICY students_admin_update ON public.students
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE POLICY students_admin_delete ON public.students
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- BARCODES (Students can read ONLY their own barcode; never insert/modify)
CREATE POLICY barcodes_select_policy ON public.barcodes
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.students s
      WHERE s.id = barcodes.student_id AND s.user_id = auth.uid()
    )
  );

CREATE POLICY barcodes_admin_write ON public.barcodes
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ATTENDANCE (Students read ONLY own; Staff with permission read; Admin/server write)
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

CREATE POLICY attendance_admin_write ON public.attendance
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- SCAN LOGS (Admin and authorized staff only)
CREATE POLICY scan_logs_select_policy ON public.scan_logs
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_staff_permission('can_view_attendance')
  );

CREATE POLICY scan_logs_admin_insert ON public.scan_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR public.has_staff_permission('can_scan'));

-- ATTENDANCE AUDIT LOGS (Admin read/write; staff with correction permission can read)
CREATE POLICY audit_logs_select_policy ON public.attendance_audit_logs
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_staff_permission('can_correct_attendance')
  );

CREATE POLICY audit_logs_admin_insert ON public.attendance_audit_logs
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin() OR public.has_staff_permission('can_correct_attendance'));

-- COLLEGE SETTINGS
CREATE POLICY college_settings_select_auth ON public.college_settings
  FOR SELECT TO authenticated USING (true);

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

CREATE POLICY storage_student_photos_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'student-photos');

CREATE POLICY storage_student_photos_admin_write ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'student-photos' AND public.is_admin());

CREATE POLICY storage_student_photos_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'student-photos' AND public.is_admin());

CREATE POLICY storage_student_photos_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'student-photos' AND public.is_admin());
