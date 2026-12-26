-- =============================================================================
-- Migration 003: Default Institutional Seed Data
-- =============================================================================

INSERT INTO public.college_settings (
  college_name,
  college_short_name,
  college_address,
  logo_url,
  timezone,
  session_mode,
  weekly_holidays
)
SELECT
  'Amrita Sai',
  'Amrita Sai',
  'Paritala, Vijayawada, Andhra Pradesh',
  '/amrita-sai-logo.png',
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
