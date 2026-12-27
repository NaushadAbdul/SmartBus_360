"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  Bus,
  Mail,
  Lock,
  AlertCircle,
  Loader2,
  ArrowRight,
  ArrowLeft,
} from "lucide-react";

export default function DriverLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleDriverLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInErr || !data.user) {
        setError(signInErr?.message || "Invalid driver email or password.");
        setLoading(false);
        return;
      }

      const { data: profile, error: profErr } = await supabase
        .from("profiles")
        .select("role, is_active, staff_permissions")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profErr || !profile || !profile.is_active) {
        await supabase.auth.signOut();
        setError("Driver account is inactive or not found. Contact transport admin.");
        setLoading(false);
        return;
      }

      if (profile.role === "DRIVER" || profile.role === "ADMIN") {
        router.push("/driver/bus-tracker");
        router.refresh();
        return;
      }

      const canBroadcast = Boolean(
        (profile.staff_permissions as { can_broadcast_bus?: boolean } | null)
          ?.can_broadcast_bus
      );
      if (profile.role === "STAFF" && canBroadcast) {
        router.push("/staff/bus-tracker");
        router.refresh();
        return;
      }

      await supabase.auth.signOut();
      setError(
        "This portal is only for College Bus Drivers. Students and other staff should sign in on the main portal."
      );
      setLoading(false);
    } catch {
      setError("Network error while signing in. Please try again.");
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-[#071222] px-4 py-12 overflow-hidden">
      <div className="pointer-events-none absolute inset-0 bg-campus-grid opacity-70" />
      <div
        className="pointer-events-none absolute -top-32 -left-24 w-[460px] h-[460px] rounded-full opacity-25 blur-3xl"
        style={{ background: "radial-gradient(circle, #10b981 0%, transparent 70%)" }}
      />
      <div
        className="pointer-events-none absolute -bottom-32 -right-24 w-[460px] h-[460px] rounded-full opacity-20 blur-3xl"
        style={{ background: "radial-gradient(circle, #0ea5e9 0%, transparent 70%)" }}
      />

      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-[0_24px_60px_-15px_rgba(0,0,0,0.5)] border border-white/20 overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-emerald-400 via-teal-400 to-sky-400" />
        <div className="bg-[#081529] px-7 py-6 text-white flex items-center justify-between border-b border-slate-800/80">
          <div className="flex items-center gap-3.5">
            <div className="p-0.5 rounded-full bg-gradient-to-br from-emerald-400/70 to-teal-400/50">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/amrita-sai-logo.webp"
                alt="Amrita Sai Logo"
                className="w-11 h-11 rounded-full object-contain bg-white shrink-0"
              />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg tracking-tight">
                Amrita Sai Driver
              </h1>
              <p className="text-xs text-slate-300">
                College Bus Fleet (Bus 1 – 33)
              </p>
            </div>
          </div>
          <span className="p-2 rounded-xl bg-emerald-400/10 border border-emerald-400/25">
            <Bus className="w-5 h-5 text-emerald-300" />
          </span>
        </div>

        <div className="p-7 space-y-5">
          <p className="text-sm text-slate-600">
            Sign in with your Driver ID email &amp; password provided by the College
            Transport Admin to start sharing live bus GPS.
          </p>

          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-sm text-rose-700 flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleDriverLogin} className="space-y-4">
            <div>
              <label
                htmlFor="driver-email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Driver Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="driver-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="driver22@amritasai.org.in"
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="driver-password"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="driver-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 disabled:opacity-60 text-white font-bold py-3.5 text-sm transition-all shadow-md shadow-emerald-600/20 cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Opening Driver Portal...
                </>
              ) : (
                <>
                  Sign In as Driver
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
            <Link
              href="/login"
              className="inline-flex items-center gap-1 font-semibold text-teal-700 hover:underline"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Student / Admin Login
            </Link>
            <span className="text-slate-400">Bus GPS Portal</span>
          </div>
        </div>
      </div>
    </div>
  );
}
