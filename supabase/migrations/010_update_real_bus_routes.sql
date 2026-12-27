-- ============================================================================
-- Migration 010: Replace Placeholder Bus Routes with Official College Roster Routes
-- ============================================================================
-- Replaces early placeholder corridors in public.buses with the 26 official
-- bus routes from the College Transport Management Excel dataset.

WITH real_bus_routes(bus_code, bus_number, route_name) AS (
  VALUES
    (3,  'BUS-03', 'Bus 3 — KESARAPALLI'),
    (4,  'BUS-04', 'Bus 4 — Paritala'),
    (7,  'BUS-07', 'Bus 7 — Gattu Bhimavaram'),
    (8,  'BUS-08', 'Bus 8 — VEMULAPALLI'),
    (12, 'BUS-12', 'Bus 12 — VELADIKOTHAPALEM'),
    (13, 'BUS-13', 'Bus 13 — Ganginenipalem'),
    (14, 'BUS-14', 'Bus 14 — Sivapuram'),
    (15, 'BUS-15', 'Bus 15 — Vatsavai'),
    (16, 'BUS-16', 'Bus 16 — KONDAPALLI'),
    (17, 'BUS-17', 'Bus 17 — Nunna'),
    (18, 'BUS-18', 'Bus 18 — BADRI RAJ PALEM'),
    (19, 'BUS-19', 'Bus 19 — VUYYURU'),
    (20, 'BUS-20', 'Bus 20 — CHANDRALA'),
    (21, 'BUS-21', 'Bus 21 — SWATHI CENTER'),
    (22, 'BUS-22', 'Bus 22 — Gottumukkala'),
    (23, 'BUS-23', 'Bus 23 — NUTHAKKI'),
    (24, 'BUS-24', 'Bus 24 — GANAPAVARAM'),
    (25, 'BUS-25', 'Bus 25 — Cherukumapalem'),
    (26, 'BUS-26', 'Bus 26 — Thulluru Route'),
    (27, 'BUS-27', 'Bus 27 — Jayanthi'),
    (28, 'BUS-28', 'Bus 28 — PEDDAPURAM'),
    (29, 'BUS-29', 'Bus 29 — ROUTE: THAKKELAPADU'),
    (30, 'BUS-30', 'Bus 30 — MANGALAGIRI'),
    (31, 'BUS-31', 'Bus 31 — TENALI'),
    (32, 'BUS-32', 'Bus 32 — KONDAPETA'),
    (33, 'BUS-33', 'Bus 33 — PANJACENTER')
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
  r.bus_number,
  r.bus_code,
  r.route_name,
  50,
  'BUSKEY-' || UPPER(ENCODE(gen_random_bytes(12), 'hex')),
  'IDLE',
  true
FROM real_bus_routes r
ON CONFLICT (bus_number) DO UPDATE
  SET
    bus_code = EXCLUDED.bus_code,
    route_name = EXCLUDED.route_name;

NOTIFY pgrst, 'reload schema';
