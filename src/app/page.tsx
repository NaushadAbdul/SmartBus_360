import { redirect } from "next/navigation";
import { getAuthenticatedProfile, getHomePathForRole } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import Link from "next/link";
import {
  ShieldCheck,
  QrCode,
  ScanLine,
  FileSpreadsheet,
  ArrowRight,
  AlertTriangle,
  Bus,
  Clock,
  Sparkles,
} from "lucide-react";

export default async function HomePage() {
  if (isSupabaseConfigured()) {
    const profile = await getAuthenticatedProfile();
    if (profile) {
      redirect(getHomePathForRole(profile.role));
    }
  }

  const configured = isSupabaseConfigured();

  return (
    <main className="relative min-h-screen bg-[#071222] text-white flex flex-col overflow-hidden">
      {/* Ambient architectural lighting + grid texture */}
      <div className="pointer-events-none absolute inset-0 bg-campus-grid opacity-70" />
      <div
        className="pointer-events-none absolute -top-40 -left-32 w-[540px] h-[540px] rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(circle, #14b8a6 0%, transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute -bottom-48 -right-24 w-[620px] h-[620px] rounded-full opacity-20 blur-3xl"
        style={{ background: "radial-gradient(circle, #38bdf8 0%, transparent 70%)" }}
      />

      <header className="relative z-10 border-b border-white/10 bg-[#071222]/80 backdrop-blur-xl">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <div className="p-0.5 rounded-full bg-gradient-to-br from-teal-400/70 via-white/25 to-amber-300/60 shadow-lg shadow-teal-500/10">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/amrita-sai-logo.webp"
                alt="Amrita Sai Logo"
                className="w-11 h-11 rounded-full object-contain bg-white shrink-0"
              />
            </div>
            <div>
              <p className="font-display font-bold text-base sm:text-lg tracking-tight text-white">
                Amrita Sai
              </p>
              <p className="text-[11px] sm:text-xs text-slate-300/90">
                Institute of Science &amp; Technology • Paritala, Vijayawada
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/driver-login"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-slate-200 font-semibold text-xs px-3.5 py-2.5 transition-colors"
            >
              <Bus className="w-3.5 h-3.5 text-teal-300" />
              Driver GPS
            </Link>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 hover:from-teal-300 hover:to-emerald-300 text-slate-950 font-bold text-xs sm:text-sm px-4 py-2.5 transition-all shadow-lg shadow-teal-500/25"
            >
              Portal Sign In
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </header>

      <section className="relative z-10 flex-1 flex items-center">
        <div className="max-w-6xl mx-auto px-5 sm:px-6 py-12 lg:py-16 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-teal-400/10 border border-teal-400/30 px-4 py-1.5 text-xs font-semibold text-teal-200 backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5 text-teal-300" />
              Institutional Smart Campus Infrastructure
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-extrabold tracking-tight leading-[1.06] text-white">
              Automated Barcode{" "}
              <span className="bg-gradient-to-r from-teal-300 via-emerald-200 to-sky-300 bg-clip-text text-transparent">
                Attendance &amp; Fleet
              </span>{" "}
              Command
            </h1>

            <p className="text-slate-300 text-base sm:text-lg max-w-2xl leading-relaxed">
              Generate opaque Code 128 student identity cards, approve mobile camera scans
              in real time across scheduled Morning &amp; Evening windows, sync official 12-month
              Attendance Registers, and track Buses 1–33 live to Paritala Campus.
            </p>

            {!configured && (
              <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4 text-amber-100 text-sm flex gap-3 items-start backdrop-blur-sm">
                <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Supabase Configuration Required</p>
                  <p className="text-amber-200/90 mt-1">
                    Copy <code className="font-mono bg-black/30 px-1.5 py-0.5 rounded">.env.example</code> to{" "}
                    <code className="font-mono bg-black/30 px-1.5 py-0.5 rounded">.env.local</code>, add your
                    Supabase URL &amp; keys, and run the SQL migrations in{" "}
                    <code className="font-mono bg-black/30 px-1.5 py-0.5 rounded">supabase/migrations/</code>.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-3.5 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-teal-400 to-emerald-400 hover:from-teal-300 hover:to-emerald-300 text-slate-950 font-bold px-6 py-3.5 text-sm transition-all shadow-xl shadow-teal-500/25"
              >
                Access Institutional Portal
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login?role=student"
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold px-5 py-3.5 text-sm transition-colors backdrop-blur-sm"
              >
                Student Register &amp; ID
              </Link>
              <Link
                href="/driver-login"
                className="inline-flex items-center gap-2 rounded-xl bg-white/[0.06] hover:bg-white/15 border border-teal-400/35 text-teal-200 font-semibold px-5 py-3.5 text-sm transition-colors backdrop-blur-sm"
              >
                <Bus className="w-4 h-4 text-teal-300" />
                Bus Driver Sign In
              </Link>
            </div>

            <div className="pt-4 grid grid-cols-3 gap-3 max-w-lg border-t border-white/10">
              <div>
                <p className="font-mono text-lg sm:text-xl font-bold text-teal-300">Code 128</p>
                <p className="text-[11px] text-slate-400">Zero-PII Tokens</p>
              </div>
              <div>
                <p className="font-mono text-lg sm:text-xl font-bold text-white">Bus 01–33</p>
                <p className="text-[11px] text-slate-400">Live GPS &amp; Seats</p>
              </div>
              <div>
                <p className="font-mono text-lg sm:text-xl font-bold text-sky-300">12 × 31</p>
                <p className="text-[11px] text-slate-400">Morning &amp; Evening Sheets</p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 grid gap-4">
            <div className="group rounded-2xl border border-white/15 bg-gradient-to-br from-white/[0.09] to-white/[0.03] p-5 backdrop-blur-md hover:border-teal-400/40 transition-all shadow-xl shadow-black/20">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-xl bg-teal-400/15 border border-teal-400/25 text-teal-300 shrink-0">
                  <ScanLine className="w-5 h-5" />
                </div>
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-base text-white">
                      Scheduled Mobile Scanner
                    </h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-400/15 border border-emerald-400/30 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-300">
                      <Clock className="w-2.5 h-2.5" />
                      AM / PM
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Rear camera Code 128 recognition with Admin Approve/Cancel verification,
                    duplicate guard, and scheduled Morning &amp; Evening activation.
                  </p>
                </div>
              </div>
            </div>

            <div className="group rounded-2xl border border-white/15 bg-gradient-to-br from-white/[0.09] to-white/[0.03] p-5 backdrop-blur-md hover:border-sky-400/40 transition-all shadow-xl shadow-black/20">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-xl bg-sky-400/15 border border-sky-400/25 text-sky-300 shrink-0">
                  <Bus className="w-5 h-5" />
                </div>
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-base text-white">
                      Live Bus Fleet &amp; Seat Telemetry
                    </h2>
                    <span className="rounded-full bg-sky-400/15 border border-sky-400/30 px-2 py-0.5 text-[10px] font-mono font-bold text-sky-200">
                      0 / 50
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Real-time Leaflet GPS map for Admin, Staff &amp; Students with driver phone,
                    ETA to campus, and instant passenger count reset on trip stop.
                  </p>
                </div>
              </div>
            </div>

            <div className="group rounded-2xl border border-white/15 bg-gradient-to-br from-white/[0.09] to-white/[0.03] p-5 backdrop-blur-md hover:border-amber-400/40 transition-all shadow-xl shadow-black/20">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-xl bg-amber-400/15 border border-amber-400/25 text-amber-300 shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-base text-white">
                      Morning &amp; Evening Registers
                    </h2>
                    <span className="rounded-full bg-amber-400/15 border border-amber-400/30 px-2 py-0.5 text-[10px] font-mono font-bold text-amber-200">
                      PDF / XLSX
                    </span>
                  </div>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Separate Morning &amp; Evening 12-month × 31-day college registers wired
                    live to PostgreSQL, Academic Calendar, and printable ID cards.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="relative z-10 border-t border-white/10 bg-[#071222]/80 px-6 py-4">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-400" />
            <span>Amrita Sai Institute of Science &amp; Technology • Paritala</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5 text-teal-400" />
              Supabase RLS Secured
            </span>
          </div>
        </div>
      </footer>
    </main>
  );
}
