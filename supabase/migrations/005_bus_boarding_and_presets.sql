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

-- 3. Pre-seed Buses 1 to 33 across campus corridors (idempotent; driver phone & live GPS set on trip start)
WITH route_templates(idx, route_label) AS (
  VALUES
    (0, 'Nandigama → Paritala College'),
    (1, 'Jaggayyapeta → Paritala College'),
    (2, 'Chilakallu → Paritala College'),
    (3, 'Gollapudi → Paritala College'),
    (4, 'Ibrahimpatnam → Gollapudi → College'),
    (5, 'Bhavanipuram → Paritala College'),
    (6, 'Singh Nagar → Paritala College'),
    (7, 'Chittinagar → Paritala College'),
    (8, 'Mangalagiri → Paritala College')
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
  rt.route_label,
  50,
  'BUSKEY-' || UPPER(ENCODE(gen_random_bytes(12), 'hex')),
  'IDLE',
  true
FROM generate_series(1, 33) AS n
JOIN route_templates rt ON rt.idx = ((n - 1) % 9)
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
