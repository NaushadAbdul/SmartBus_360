-- =============================================================================
-- Migration 006: Dedicated DRIVER Role & Isolated Bus GPS Permissions
-- =============================================================================

-- 1. Allow 'DRIVER' role on public.profiles
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check CHECK (role IN ('ADMIN', 'STAFF', 'STUDENT', 'DRIVER'));

-- 2. Allow active DRIVER role to broadcast bus live GPS & manage trip status
DROP POLICY IF EXISTS bus_live_locations_driver_or_admin_write ON public.bus_live_locations;
CREATE POLICY bus_live_locations_driver_or_admin_write ON public.bus_live_locations
  FOR ALL TO authenticated
  USING (
    public.is_admin()
    OR public.get_my_role() = 'DRIVER'
    OR public.has_staff_permission('can_broadcast_bus')
    OR EXISTS (
      SELECT 1 FROM public.buses b
      WHERE b.id = bus_live_locations.bus_id AND b.driver_profile_id = auth.uid()
    )
  )
  WITH CHECK (
    public.is_admin()
    OR public.get_my_role() = 'DRIVER'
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
    OR public.get_my_role() = 'DRIVER'
    OR public.has_staff_permission('can_broadcast_bus')
  );

DROP POLICY IF EXISTS bus_location_history_insert_driver_admin ON public.bus_location_history;
CREATE POLICY bus_location_history_insert_driver_admin ON public.bus_location_history
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin()
    OR public.get_my_role() = 'DRIVER'
    OR public.has_staff_permission('can_broadcast_bus')
  );
