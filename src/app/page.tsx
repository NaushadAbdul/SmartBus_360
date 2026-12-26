import { redirect } from "next/navigation";
import { getAuthenticatedProfile, getHomePathForRole } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import Link from "next/link";
import { ShieldCheck, QrCode, ScanLine, FileSpreadsheet, ArrowRight, AlertTriangle } from "lucide-react";

export default async function HomePage() {
  if (isSupabaseConfigured()) {
    const profile = await getAuthenticatedProfile();
    if (profile) {
      redirect(getHomePathForRole(profile.role));
    }
  }

  const configured = isSupabaseConfigured();

  return (
    <main className="min-h-screen bg-[#0b192c] text-white flex flex-col">
      <header className="border-b border-white/10 bg-[#0b192c]/90 backdrop-blur">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/amrita-sai-logo.webp"
              alt="Amrita Sai Logo"
              className="w-11 h-11 rounded-full object-contain shrink-0"
            />
            <div>
              <p className="font-display font-bold text-base tracking-tight">Amrita Sai</p>
              <p className="text-xs text-slate-400">Institute of Science &amp; Technology • Paritala</p>
            </div>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm px-4 py-2 transition-colors"
          >
            Portal Sign In
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </header>

      <section className="flex-1 flex items-center">
        <div className="max-w-6xl mx-auto px-6 py-16 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-teal-500/10 border border-teal-400/25 px-3.5 py-1 text-xs font-medium text-teal-300">
              <ShieldCheck className="w-3.5 h-3.5" />
              Role-Protected Academic Attendance Infrastructure
            </span>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-[1.1]">
              Automated Barcode Attendance &amp; Live Digital Registers
            </h1>
            <p className="text-slate-300 text-lg max-w-2xl leading-relaxed">
              Register students once to generate cryptographically unique Code 128 ID cards,
              scan directly from any mobile browser camera, and sync every verified entry to
              the official 12-month College Attendance Register in real time.
            </p>

            {!configured && (
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-amber-100 text-sm flex gap-3 items-start">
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

            <div className="flex flex-wrap gap-4 pt-2">
              <Link
                href="/login"
                className="inline-flex items-center gap-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold px-6 py-3.5 text-sm transition-colors shadow-lg shadow-teal-500/20"
              >
                Access Institutional Portal
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login?role=student"
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold px-6 py-3.5 text-sm transition-colors"
              >
                Student Register &amp; ID Card
              </Link>
              <Link
                href="/driver-login"
                className="inline-flex items-center gap-2 rounded-xl bg-white/10 hover:bg-white/15 border border-teal-400/30 text-teal-200 font-semibold px-6 py-3.5 text-sm transition-colors"
              >
                Bus Driver Sign In
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid gap-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
              <div className="flex items-start gap-4">
                <div className="p-2.5 rounded-xl bg-teal-500/15 text-teal-300">
                  <ScanLine className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base">Mobile Camera Scanner</h2>
                  <p className="text-sm text-slate-300 mt-1">
                    Instant Code 128 recognition via rear camera with duplicate-scan guard,
                    photo verification, and IST server timestamps.
                  </p>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
              <div className="flex items-start gap-4">
                <div className="p-2.5 rounded-xl bg-sky-500/15 text-sky-300">
                  <QrCode className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base">Opaque Code 128 ID Cards</h2>
                  <p className="text-sm text-slate-300 mt-1">
                    Zero PII encoded inside the barcode. Export crisp PNG, SVG, and printable PDF
                    college identity cards automatically.
                  </p>
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur">
              <div className="flex items-start gap-4">
                <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-300">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-base">Digital Attendance Register</h2>
                  <p className="text-sm text-slate-300 mt-1">
                    Traditional 12-month × 31-day college register connected live to PostgreSQL and
                    the Academic Calendar, with PDF &amp; Excel exports.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
