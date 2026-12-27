"use client";

import { Suspense, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { TransportHelpWidget } from "@/components/support/TransportHelpWidget";
import {
  isInstitutionalStudentEmail,
  STUDENT_ALLOWED_DOMAIN,
} from "@/lib/validators/schemas";
import {
  Lock,
  Mail,
  AlertCircle,
  Loader2,
  ShieldCheck,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";

const PERSONAL_EMAIL_DOMAINS = [
  "@gmail.com",
  "@yahoo.com",
  "@yahoo.in",
  "@outlook.com",
  "@hotmail.com",
  "@live.com",
  "@icloud.com",
  "@proton.me",
  "@protonmail.com",
  "@rediffmail.com",
];

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialQueryError = useMemo(() => {
    const code = searchParams.get("error");
    const msg = searchParams.get("msg");
    switch (code) {
      case "personal-account-blocked":
        return `Personal Google or email accounts are blocked. Students must sign in using their official ${STUDENT_ALLOWED_DOMAIN} account.`;
      case "multi-device-restricted":
        return "This student account is already logged in on another device. Only one active device is permitted per student — you have been automatically logged out.";
      case "not-in-transport-roster":
        return "Access denied: your student ID is not listed in the College Bus Transport Management enrollment roster. Only bus-enrolled students can access this portal.";
      case "unverified-email":
        return "Your email address is not verified yet. Please click the verification link sent to your @amritasai.org.in inbox.";
      case "student-not-registered":
        return "Your @amritasai.org.in email is verified, but your student profile has not been registered by an administrator yet.";
      case "account-disabled":
        return "Your account has been deactivated. Contact college administration.";
      case "verification-failed":
        return msg || "Email verification link expired or invalid. Request a new verification email below.";
      case "oauth-failed":
        return msg || "Google sign-in could not be completed. Please try again.";
      default:
        return null;
    }
  }, [searchParams]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [resendingVerification, setResendingVerification] = useState(false);
  const [showResendVerification, setShowResendVerification] = useState(false);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(initialQueryError);

  async function handleGoogleLogin() {
    setError(null);
    setInfoMsg(null);
    setGoogleLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: oauthErr } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback`,
          queryParams: {
            hd: "amritasai.org.in",
            prompt: "select_account",
          },
        },
      });
      if (oauthErr) {
        setError(oauthErr.message);
        setGoogleLoading(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to start Google authentication."
      );
      setGoogleLoading(false);
    }
  }

  async function handleResendVerification() {
    const normalizedEmail = email.trim().toLowerCase();
    if (!isInstitutionalStudentEmail(normalizedEmail)) {
      setError(`Enter a valid ${STUDENT_ALLOWED_DOMAIN} email to resend verification.`);
      return;
    }
    setResendingVerification(true);
    setError(null);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: resendErr } = await supabase.auth.resend({
        type: "signup",
        email: normalizedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });
      if (resendErr) {
        setError(resendErr.message);
      } else {
        setInfoMsg(
          `Verification email sent to ${normalizedEmail}. Check your college inbox.`
        );
        setShowResendVerification(false);
      }
    } finally {
      setResendingVerification(false);
    }
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setShowResendVerification(false);

    const normalizedEmail = email.trim().toLowerCase();

    if (PERSONAL_EMAIL_DOMAINS.some((domain) => normalizedEmail.endsWith(domain))) {
      setError(
        `Personal email accounts are not allowed. Students must sign in using their official ${STUDENT_ALLOWED_DOMAIN} college email.`
      );
      return;
    }

    setLoading(true);

    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });

      if (signInError || !data.user) {
        const msg = signInError?.message || "Invalid email or password.";
        if (/email not confirmed/i.test(msg)) {
          setShowResendVerification(true);
          setError(
            "Your email address is not verified yet. Check your @amritasai.org.in inbox or resend the verification email."
          );
        } else {
          setError(msg);
        }
        setLoading(false);
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, email, is_active")
        .eq("id", data.user.id)
        .maybeSingle();

      if (profileError || !profile) {
        if (isInstitutionalStudentEmail(normalizedEmail)) {
          const ensureRes = await fetch("/api/auth/ensure-student-profile", {
            method: "POST",
          });
          if (ensureRes.ok) {
            router.push("/student/dashboard");
            router.refresh();
            return;
          }
          const ensureJson = (await ensureRes.json().catch(() => ({}))) as {
            error?: string;
          };
          await supabase.auth.signOut({ scope: "local" });
          setError(
            ensureJson.error === "multi-device-restricted"
              ? "This student account is already logged in on another device. Only one active device is permitted per student."
              : ensureJson.error === "not-in-transport-roster"
                ? "Access denied: your student ID is not listed in the College Bus Transport Management enrollment roster. Only bus-enrolled students can access this portal."
                : "Account profile not found. Contact your college administrator."
          );
          setLoading(false);
          return;
        }
        await supabase.auth.signOut({ scope: "local" });
        setError("Account profile not found. Contact your college administrator.");
        setLoading(false);
        return;
      }

      if (!profile.is_active) {
        await supabase.auth.signOut({ scope: "local" });
        setError("Your account has been deactivated. Contact administration.");
        setLoading(false);
        return;
      }

      if (profile.role === "STUDENT") {
        if (
          !isInstitutionalStudentEmail(profile.email) ||
          !isInstitutionalStudentEmail(data.user.email || "")
        ) {
          await supabase.auth.signOut({ scope: "local" });
          setError(
            `Personal email accounts cannot log in. Only official ${STUDENT_ALLOWED_DOMAIN} student emails are permitted.`
          );
          setLoading(false);
          return;
        }
        if (!data.user.email_confirmed_at) {
          await supabase.auth.signOut({ scope: "local" });
          setShowResendVerification(true);
          setError(
            "Please verify your @amritasai.org.in email address before accessing the Student Portal."
          );
          setLoading(false);
          return;
        }
        const transportVerifyRes = await fetch("/api/auth/ensure-student-profile", {
          method: "POST",
        });
        if (!transportVerifyRes.ok) {
          const tvJson = (await transportVerifyRes.json().catch(() => ({}))) as {
            error?: string;
          };
          await supabase.auth.signOut({ scope: "local" });
          setError(
            tvJson.error === "multi-device-restricted"
              ? "This student account is already logged in on another device. Only one active device is permitted per student — you have been automatically logged out."
              : tvJson.error === "not-in-transport-roster"
                ? "Access denied: your student ID is not listed in the College Bus Transport Management enrollment roster. Only bus-enrolled students can access this portal."
                : "Your transport enrollment could not be verified. Contact the Transport Administrator."
          );
          setLoading(false);
          return;
        }
      }

      if (profile.role === "ADMIN") {
        router.push("/admin/dashboard");
      } else if (profile.role === "STAFF") {
        router.push("/staff/dashboard");
      } else if (profile.role === "DRIVER") {
        router.push("/driver/bus-tracker");
      } else {
        router.push("/student/dashboard");
      }
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to sign in. Verify Supabase environment variables."
      );
      setLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-[#faf9f6] px-4 py-12 overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 12% 18%, rgba(23, 63, 53, 0.1) 0%, transparent 45%), radial-gradient(circle at 86% 84%, rgba(223, 97, 48, 0.09) 0%, transparent 45%)",
        }}
      />

      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-[0_24px_60px_-15px_rgba(23,63,53,0.18)] border border-[#e6e3da] overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#df6130] via-[#ea7c4e] to-[#173f35]" />
        <div className="bg-[#173f35] px-7 py-6 text-white flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="p-0.5 rounded-full bg-white/25">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/amrita-sai-logo.webp"
                alt="Amrita Sai Logo"
                className="w-11 h-11 rounded-full object-contain bg-white shrink-0"
              />
            </div>
            <div>
              <h1 className="font-display font-extrabold text-lg tracking-tight">
                <span className="text-white">SMARTBUS</span>
                <span className="text-[#ffb08f]">-360</span>
              </h1>
              <p className="text-xs text-emerald-100/90">
                Amrita Sai Institutional Bus &amp; Attendance Portal
              </p>
            </div>
          </div>
          <span className="p-2 rounded-xl bg-white/10 border border-white/15">
            <ShieldCheck className="w-5 h-5 text-[#ffb08f]" />
          </span>
        </div>

        <div className="p-7 space-y-5">
          <div>
            <h2 className="font-display font-bold text-xl text-slate-900">
              Sign in to your account
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Bus-enrolled students sign in with their official{" "}
              <span className="font-mono font-semibold text-slate-700">
                @amritasai.org.in
              </span>{" "}
              Google account — only students in the College Transport Management roster are
              permitted.
            </p>
          </div>

          {infoMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-800 flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>{infoMsg}</span>
            </div>
          )}

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-sm text-red-700 space-y-2">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
              {showResendVerification && (
                <button
                  type="button"
                  disabled={resendingVerification}
                  onClick={() => void handleResendVerification()}
                  className="text-xs font-bold underline text-red-800 hover:text-red-950 cursor-pointer"
                >
                  {resendingVerification
                    ? "Sending verification email..."
                    : "Resend verification email"}
                </button>
              )}
            </div>
          )}

          {/* Google OAuth Button */}
          <button
            type="button"
            disabled={googleLoading || loading}
            onClick={() => void handleGoogleLogin()}
            className="btn-ivory group w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 rounded-xl font-semibold py-3 text-sm"
          >
            {googleLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-slate-700" />
            ) : (
              <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
            )}
            <span>
              {googleLoading
                ? "Connecting to Google..."
                : "Continue with Google (@amritasai.org.in)"}
            </span>
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-slate-200" />
            <span className="shrink mx-3 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Or sign in with password
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-semibold uppercase tracking-wider text-slate-600 mb-1.5"
              >
                Institutional Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="24aj1a4231@amritasai.org.in"
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="password"
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="text-xs font-medium text-teal-700 hover:text-teal-800"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="btn-terracotta group w-full min-h-[46px] inline-flex items-center justify-center gap-2 rounded-full font-bold py-3.5 text-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying credentials...
                </>
              ) : (
                <>
                  <span>Sign In</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </>
              )}
            </button>
          </form>

          <div className="pt-2 border-t border-slate-100 flex flex-col items-center gap-2 text-xs text-slate-500">
            <Link
              href="/driver-login"
              className="font-semibold text-teal-700 hover:text-teal-800 hover:underline"
            >
              College Bus Driver? Open Driver Sign In →
            </Link>
            <p>Protected by Supabase Auth, Google OAuth &amp; Email Verification.</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#faf9f6]" />}>
      <LoginContent />
      <TransportHelpWidget />
    </Suspense>
  );
}
