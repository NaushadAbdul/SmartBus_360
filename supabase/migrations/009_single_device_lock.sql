-- ============================================================================
-- Migration 009: Strict Single-Device Session Lock for Students
-- ============================================================================
-- Ensures each student account can only be logged in on ONE active device at a time.
-- Any attempt to sign in from a second device is restricted and automatically logged out.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS active_device_token TEXT,
  ADD COLUMN IF NOT EXISTS active_device_updated_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_profiles_active_device
  ON public.profiles(id, active_device_token)
  WHERE active_device_token IS NOT NULL;

NOTIFY pgrst, 'reload schema';
