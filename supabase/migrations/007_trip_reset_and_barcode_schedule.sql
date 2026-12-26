-- ============================================================================
-- Migration 007: Instant Bus Trip Count Reset & Barcode Active Time Schedule
-- ============================================================================
-- 1. Adds buses.trip_started_at and attendance.bus_boarded_at so that stopping
--    a live bus trip (END_TRIP) immediately resets the bus's live passenger count
--    to 0 / 50 while preserving historical attendance rows cleanly.
-- 2. Adds barcode active schedule settings to public.college_settings so admins
--    can set Morning and Evening barcode activation windows (e.g. active again
--    at 4:00 PM / 16:00 IST) or manually override barcode active status.
-- 3. Ensures separate MORNING and EVENING attendance sessions exist and are active
--    in MULTI session mode for separate Morning & Evening attendance registers.

ALTER TABLE public.buses
  ADD COLUMN IF NOT EXISTS trip_started_at TIMESTAMPTZ;

ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS bus_boarded_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_attendance_bus_boarded
  ON public.attendance (bus_id, bus_boarded_at)
  WHERE bus_id IS NOT NULL;

-- Backfill trip_started_at for any currently active trip
UPDATE public.buses
SET trip_started_at = COALESCE(trip_started_at, updated_at, NOW())
WHERE trip_status = 'ON_ROUTE' AND trip_started_at IS NULL;

-- Extend college_settings with admin barcode active schedule configuration
ALTER TABLE public.college_settings
  ADD COLUMN IF NOT EXISTS barcode_schedule_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS barcode_force_active BOOLEAN,
  ADD COLUMN IF NOT EXISTS morning_start_time TEXT NOT NULL DEFAULT '07:30',
  ADD COLUMN IF NOT EXISTS morning_end_time TEXT NOT NULL DEFAULT '10:30',
  ADD COLUMN IF NOT EXISTS evening_start_time TEXT NOT NULL DEFAULT '16:00',
  ADD COLUMN IF NOT EXISTS evening_end_time TEXT NOT NULL DEFAULT '19:00';

-- Switch college_settings default session_mode to MULTI so Morning & Evening registers work seamlessly
UPDATE public.college_settings
SET session_mode = 'MULTI'
WHERE session_mode = 'SINGLE';

-- Upsert MORNING session
INSERT INTO public.attendance_sessions (code, name, start_time, end_time, is_active, sort_order)
VALUES ('MORNING', 'Morning Session', '07:30:00', '10:30:00', TRUE, 1)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    start_time = EXCLUDED.start_time,
    end_time = EXCLUDED.end_time,
    is_active = TRUE,
    sort_order = 1;

-- Upsert EVENING session (preserve AFTERNOON if referenced by existing attendance FK; also ensure EVENING exists)
INSERT INTO public.attendance_sessions (code, name, start_time, end_time, is_active, sort_order)
VALUES ('EVENING', 'Evening Session', '16:00:00', '19:00:00', TRUE, 2)
ON CONFLICT (code) DO UPDATE
SET name = EXCLUDED.name,
    start_time = EXCLUDED.start_time,
    end_time = EXCLUDED.end_time,
    is_active = TRUE,
    sort_order = 2;

-- Reload schema cache for PostgREST
NOTIFY pgrst, 'reload schema';
