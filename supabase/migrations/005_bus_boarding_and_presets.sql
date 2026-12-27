-- =============================================================================
-- Migration 005: Bus 1-33 Presets, Exact Driver Start Origin, Seat Capacity &
-- Barcode Boarding Integration for Amrita Sai Institute of Science & Technology
-- =============================================================================

-- 1. Extend buses with numeric bus code (1..33), seat capacity, and driver start coordinates
ALTER TABLE public.buses
  ADD COLUMN IF NOT EXISTS bus_code INT,
  ADD COLUMN IF NOT EXISTS capacity INT NOT NULL DEFAULT 50,
  ADD COLUMN IF NOT EXISTS start_lat DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS start_lng DOUBLE PRECISION;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_buses_capacity'
  ) THEN
    ALTER TABLE public.buses ADD CONSTRAINT chk_buses_capacity CHECK (capacity BETWEEN 1 AND 120);
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_buses_bus_code
  ON public.buses(bus_code) WHERE bus_code IS NOT NULL;

-- 2. Link approved attendance barcode scans to the boarded college bus
ALTER TABLE public.attendance
  ADD COLUMN IF NOT EXISTS bus_id UUID REFERENCES public.buses(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_bus_date
  ON public.attendance(bus_id, attendance_date);

-- 3. Pre-seed Buses 1 to 33 using official college transport routes (idempotent; driver phone & live GPS set on trip start)
WITH route_templates(bus_num, route_label) AS (
  VALUES
    (3,  'Bus 3 — KESARAPALLI'),
    (4,  'Bus 4 — Paritala'),
    (7,  'Bus 7 — Gattu Bhimavaram'),
    (8,  'Bus 8 — VEMULAPALLI'),
    (12, 'Bus 12 — VELADIKOTHAPALEM'),
    (13, 'Bus 13 — Ganginenipalem'),
    (14, 'Bus 14 — Sivapuram'),
    (15, 'Bus 15 — Vatsavai'),
    (16, 'Bus 16 — KONDAPALLI'),
    (17, 'Bus 17 — Nunna'),
    (18, 'Bus 18 — BADRI RAJ PALEM'),
    (19, 'Bus 19 — VUYYURU'),
    (20, 'Bus 20 — CHANDRALA'),
    (21, 'Bus 21 — SWATHI CENTER'),
    (22, 'Bus 22 — Gottumukkala'),
    (23, 'Bus 23 — NUTHAKKI'),
    (24, 'Bus 24 — GANAPAVARAM'),
    (25, 'Bus 25 — Cherukumapalem'),
    (26, 'Bus 26 — Thulluru Route'),
    (27, 'Bus 27 — Jayanthi'),
    (28, 'Bus 28 — PEDDAPURAM'),
    (29, 'Bus 29 — ROUTE: THAKKELAPADU'),
    (30, 'Bus 30 — MANGALAGIRI'),
    (31, 'Bus 31 — TENALI'),
    (32, 'Bus 32 — KONDAPETA'),
    (33, 'Bus 33 — PANJACENTER')
)
INSERT INTO public.buses (
  bus_number,
  bus_code,
  route_name,
  capacity,
  device_key,
  trip_status,
  is_active
)
SELECT
  'BUS-' || LPAD(n::text, 2, '0'),
  n,
  COALESCE(rt.route_label, 'Bus ' || n::text || ' — College Route'),
  50,
  'BUSKEY-' || UPPER(ENCODE(gen_random_bytes(12), 'hex')),
  'IDLE',
  true
FROM generate_series(1, 33) AS n
LEFT JOIN route_templates rt ON rt.bus_num = n
ON CONFLICT (bus_number) DO NOTHING;

-- 4. Enable Realtime updates on attendance table so live onboard bus counts update automatically
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance;
  END IF;
EXCEPTION WHEN duplicate_object THEN
  NULL;
END $$;
