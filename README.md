# CampusScan 360 — Smart College Barcode Attendance Management System

Production-ready Next.js + TypeScript + Tailwind CSS + Supabase PostgreSQL attendance platform with automatic Code 128 barcode generation, mobile rear-camera scanning (`@zxing/browser`), and live 12-month Digital College Attendance Registers.

## Setup Instructions

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure Supabase Environment**:
   Copy `.env.example` to `.env.local` and set:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server-only)
   - `BOOTSTRAP_ADMIN_SECRET`

3. **Run PostgreSQL Migrations**:
   Execute the SQL files in order inside the Supabase SQL Editor (or via Supabase CLI):
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_rls_policies.sql`
   - `supabase/migrations/003_seed_defaults.sql`

4. **Create First Admin Account**:
   ```bash
   node scripts/bootstrap-admin.mjs admin@college.edu StrongPass123 "Principal Admin"
   ```

5. **Run Development Server**:
   ```bash
   npm run dev
   ```
   > Note: Mobile camera access (`MediaDevices.getUserMedia`) requires **HTTPS** in production (automatically provided by Vercel).
