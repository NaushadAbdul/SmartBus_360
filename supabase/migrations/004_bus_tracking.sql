-- =============================================================================
-- Smart College Barcode-Based Automated Attendance & Bus Tracking System
-- Migration 004: Live College Bus GPS Tracking, Routes, Stops & Telemetry
-- =============================================================================

-- 1. BUSES
CREATE TABLE IF NOT EXISTS public.buses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_number TEXT UNIQUE NOT NULL,
  route_name TEXT NOT NULL,
  vehicle_reg_no TEXT,
  driver_name TEXT,
  driver_phone TEXT,
  driver_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  device_key TEXT UNIQUE NOT NULL,
  trip_status TEXT NOT NULL DEFAULT 'IDLE' CHECK (
    trip_status IN ('IDLE', 'ON_ROUTE', 'REACHED', 'MAINTENANCE')
  ),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_buses_updated_at
  BEFORE UPDATE ON public.buses
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE INDEX IF NOT EXISTS idx_buses_active ON public.buses(is_active);
CREATE INDEX IF NOT EXISTS idx_buses_driver ON public.buses(driver_profile_id);

-- 2. BUS STOPS
CREATE TABLE IF NOT EXISTS public.bus_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id UUID NOT NULL REFERENCES public.buses(id) ON DELETE CASCADE,
  stop_name TEXT NOT NULL,
  stop_order INT NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  scheduled_time TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_bus_stop_order UNIQUE (bus_id, stop_order)
);

CREATE INDEX IF NOT EXISTS idx_bus_stops_bus ON public.bus_stops(bus_id, stop_order);

-- 3. BUS LIVE LOCATIONS (1 upserted live row per bus for low-latency realtime tracking)
CREATE TABLE IF NOT EXISTS public.bus_live_locations (
  bus_id UUID PRIMARY KEY REFERENCES public.buses(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  heading DOUBLE PRECISION,
  accuracy_m DOUBLE PRECISION,
  source TEXT NOT NULL DEFAULT 'DRIVER_GPS' CHECK (
    source IN ('DRIVER_GPS', 'HARDWARE_GPS', 'ADMIN_SIM')
  ),
  updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. BUS LOCATION HISTORY (Telemetry log for auditing & playback)
CREATE TABLE IF NOT EXISTS public.bus_location_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bus_id UUID NOT NULL REFERENCES public.buses(id) ON DELETE CASCADE,
  lat DOUBLE PRECISION NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  speed_kmh DOUBLE PRECISION NOT NULL DEFAULT 0,
  heading DOUBLE PRECISION,
  source TEXT NOT NULL DEFAULT 'DRIVER_GPS',
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bus_location_history_bus_time
  ON public.bus_location_history(bus_id, recorded_at DESC);

-- 5. GRANTS & RLS POLICIES
GRANT ALL ON TABLE public.buses TO service_role;
GRANT ALL ON TABLE public.bus_stops TO service_role;
GRANT ALL ON TABLE public.bus_live_locations TO service_role;
GRANT ALL ON TABLE public.bus_location_history TO service_role;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.buses TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bus_stops TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bus_live_locations TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.bus_location_history TO authenticated;

ALTER TABLE public.buses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bus_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bus_live_locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bus_location_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS buses_select_auth ON public.buses;
CREATE POLICY buses_select_auth ON public.buses
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS buses_admin_write ON public.buses;
CREATE POLICY buses_admin_write ON public.buses
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS bus_stops_select_auth ON public.bus_stops;
CREATE POLICY bus_stops_select_auth ON public.bus_stops
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS bus_stops_admin_write ON public.bus_stops;
CREATE POLICY bus_stops_admin_write ON public.bus_stops
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS bus_live_locations_select_auth ON public.bus_live_locations;
CREATE POLICY bus_live_locations_select_auth ON public.bus_live_locations
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS bus_live_locations_driver_or_admin_write ON public.bus_live_locations;
CREATE POLICY bus_live_locations_driver_or_admin_write ON public.bus_live_locations
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.has_staff_permission('can_broadcast_bus')
    OR EXISTS (
      SELECT 1 FROM public.buses b
      WHERE b.id = bus_live_locations.bus_id AND b.driver_profile_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR public.has_staff_permission('can_broadcast_bus')
    OR EXISTS (
      SELECT 1 FROM public.buses b
      WHERE b.id = bus_live_locations.bus_id AND b.driver_profile_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS bus_location_history_select_staff_admin ON public.bus_location_history;
CREATE POLICY bus_location_history_select_staff_admin ON public.bus_location_history
  FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.has_staff_permission('can_broadcast_bus')
  );

DROP POLICY IF EXISTS bus_location_history_insert_driver_admin ON public.bus_location_history;
CREATE POLICY bus_location_history_insert_driver_admin ON public.bus_location_history
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR public.has_staff_permission('can_broadcast_bus')
  );

-- 6. ENABLE SUPABASE REALTIME BROADCASTS FOR LIVE GPS
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.bus_live_locations;
    ALTER PUBLICATION supabase_realtime ADD TABLE public.buses;
  END IF;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
