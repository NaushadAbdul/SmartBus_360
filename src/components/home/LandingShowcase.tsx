"use client";

import Link from "next/link";
import { MotionConfig, motion } from "framer-motion";
import {
  ShieldCheck,
  QrCode,
  ScanLine,
  FileSpreadsheet,
  ArrowRight,
  AlertTriangle,
  Bus,
  MapPin,
  Radio,
  CheckCircle2,
  Lock,
  Clock,
  Users,
} from "lucide-react";

const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function LandingShowcase({ configured }: { configured: boolean }) {
  return (
    <MotionConfig reducedMotion="user">
      <main className="relative min-h-screen bg-[#faf9f6] text-[#161b22] flex flex-col overflow-hidden">
        {/* Soft warm atmospheric background */}
        <div
          className="pointer-events-none fixed inset-0 -z-10"
          style={{
            backgroundImage:
              "radial-gradient(circle at 12% 18%, rgba(23, 63, 53, 0.09) 0%, transparent 42%), radial-gradient(circle at 86% 24%, rgba(223, 97, 48, 0.085) 0%, transparent 40%), radial-gradient(circle at 50% 92%, rgba(23, 63, 53, 0.06) 0%, transparent 45%)",
          }}
        />

        {/* Clean Sticky Header */}
        <motion.header
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: EASE_OUT }}
          className="sticky top-0 z-30 border-b border-[#e8e5dc]/90 bg-[#faf9f6]/90 backdrop-blur-md"
        >
          <div className="max-w-6xl mx-auto px-5 sm:px-6 h-[74px] flex items-center justify-between gap-4">
            <Link
              href="/"
              className="group flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-[#df6130] focus-visible:outline-offset-4 rounded-xl"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/amrita-sai-logo.webp"
                alt="Amrita Sai Logo"
                className="w-10 h-10 rounded-full object-contain border border-[#173f35]/20 bg-white p-0.5 shrink-0 transition-transform duration-300 group-hover:scale-105 group-hover:rotate-3"
              />
              <div className="leading-tight">
                <p className="font-display font-extrabold text-base sm:text-lg text-[#161b22] tracking-tight">
                  Amrita Sai <span className="text-[#df6130]">360</span>
                </p>
                <p className="text-[11px] font-medium text-slate-500 hidden sm:block">
                  Paritala • Fleet &amp; Barcode Attendance
                </p>
              </div>
            </Link>

            <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
              <a href="#top" className="text-[#df6130] nav-link-underline">
                Home
              </a>
              <a
                href="#features"
                className="hover:text-[#173f35] transition-colors nav-link-underline"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                className="hover:text-[#173f35] transition-colors nav-link-underline"
              >
                How It Works
              </a>
              <a
                href="#benefits"
                className="hover:text-[#173f35] transition-colors nav-link-underline"
              >
                Benefits
              </a>
              <a
                href="#contact"
                className="hover:text-[#173f35] transition-colors nav-link-underline"
              >
                Contact
              </a>
            </nav>

            <div className="flex items-center gap-2.5 sm:gap-3">
              <Link
                href="/login"
                className="inline-flex items-center min-h-[40px] px-3.5 py-2 rounded-full text-sm font-semibold text-[#161b22] hover:bg-[#efede6] hover:text-[#173f35] transition-all active:scale-95"
              >
                Sign In
              </Link>
              <Link
                href="/login"
                className="btn-terracotta group inline-flex items-center gap-1.5 min-h-[42px] rounded-full font-bold text-xs sm:text-sm px-5 py-2.5"
              >
                <span>Get Started</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>
        </motion.header>

        {/* Hero Split Section */}
        <section id="top" className="relative pt-10 pb-16 sm:pt-14 sm:pb-24">
          <div className="max-w-6xl mx-auto px-5 sm:px-6 grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Typography Column */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: EASE_OUT }}
              className="lg:col-span-6 space-y-6"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.35, delay: 0.05, ease: EASE_OUT }}
                className="inline-flex items-center gap-2 rounded-full bg-[#efede6] border border-[#e2dfd5] px-3.5 py-1.5 text-xs font-semibold text-[#173f35]"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#173f35]" />
                Intelligent College Fleet &amp; Attendance
              </motion.div>

              <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.35rem] font-extrabold tracking-tight leading-[1.07]">
                <span className="block text-[#161b22]">Smart Transportation.</span>
                <span className="block text-[#df6130] mt-1">Smarter Campus.</span>
              </h1>

              <p className="text-slate-600 text-base sm:text-[17px] leading-relaxed max-w-xl">
                An intelligent college transportation &amp; attendance platform connecting Amrita Sai
                students, bus drivers, faculty, and administrators through live Bus 1–33 GPS
                tracking, automated Code 128 barcode scanning, and centralized Morning &amp;
                Evening registers.
              </p>

              {!configured && (
                <div className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-900 text-sm flex gap-3 items-start">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">Supabase Configuration Required</p>
                    <p className="text-amber-800 mt-0.5">
                      Add your Supabase credentials in{" "}
                      <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">.env.local</code>{" "}
                      and run the SQL migrations in{" "}
                      <code className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">supabase/migrations/</code>.
                    </p>
                  </div>
                </div>
              )}

              {/* Tactile Feature Pill Tags */}
              <div className="flex flex-wrap gap-2.5 pt-1">
                {[
                  { icon: MapPin, label: "Live Bus Tracking" },
                  { icon: QrCode, label: "Smart Code 128 Attendance" },
                  { icon: Lock, label: "Secure Management" },
                ].map((pill) => {
                  const Icon = pill.icon;
                  return (
                    <span
                      key={pill.label}
                      className="inline-flex items-center gap-2 rounded-full bg-white border border-[#e5e2d9] px-3.5 py-2 text-xs font-semibold text-[#161b22] shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#173f35]/40 hover:shadow-md"
                    >
                      <Icon className="w-3.5 h-3.5 text-[#173f35]" />
                      {pill.label}
                    </span>
                  );
                })}
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-3.5 pt-2">
                <Link
                  href="/login"
                  className="btn-terracotta group inline-flex items-center gap-2 min-h-[46px] rounded-full font-bold px-7 py-3.5 text-sm"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
                <a
                  href="#features"
                  className="btn-ivory group inline-flex items-center gap-2 min-h-[46px] rounded-full font-semibold px-6 py-3.5 text-sm"
                >
                  <span>Explore Features</span>
                </a>
                <Link
                  href="/driver-login"
                  className="group inline-flex items-center gap-2 min-h-[46px] rounded-full bg-[#173f35]/10 hover:bg-[#173f35] text-[#173f35] hover:text-white font-bold px-5 py-3.5 text-xs sm:text-sm transition-all duration-200 active:scale-[0.98]"
                >
                  <Bus className="w-4 h-4 transition-transform duration-200 group-hover:scale-110" />
                  <span>Driver Sign In</span>
                </Link>
              </div>
            </motion.div>

            {/* Right Custom Illustrated Bus Scene Card */}
            <motion.div
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.12, ease: EASE_OUT }}
              className="lg:col-span-6 relative"
            >
              <div className="interactive-card relative rounded-3xl bg-white border border-[#e7e4db] p-4 sm:p-5 shadow-[0_24px_60px_-20px_rgba(23,63,53,0.18)]">
                {/* Illustrated Scene Canvas */}
                <div className="relative rounded-2xl bg-[#f7f7f4] border border-[#eceae2] overflow-hidden pt-10 pb-2 px-3 sm:px-6">
                  <svg
                    viewBox="0 0 540 270"
                    className="w-full h-auto block select-none"
                    role="img"
                    aria-label="Illustration of Amrita Sai College Bus arriving at campus bus stop with live GPS pin"
                  >
                    {/* Soft skyline blocks */}
                    <rect x="34" y="62" width="54" height="132" rx="6" fill="#ecebe5" />
                    <rect x="98" y="42" width="66" height="152" rx="6" fill="#e5e4dd" />
                    <rect x="174" y="78" width="44" height="116" rx="6" fill="#eeede8" />
                    <rect x="355" y="52" width="52" height="142" rx="6" fill="#ebeae4" />
                    <rect x="418" y="88" width="64" height="106" rx="6" fill="#e5e4dd" />

                    {/* Dashed route connection line from bus to stop */}
                    <path
                      d="M 285 152 Q 362 152 406 144"
                      fill="none"
                      stroke="#9fb3ab"
                      strokeWidth="3"
                      strokeDasharray="6 6"
                    />

                    {/* Deep forest-pine road */}
                    <rect x="16" y="192" width="508" height="46" rx="10" fill="#173f35" />
                    <line
                      x1="36"
                      y1="215"
                      x2="504"
                      y2="215"
                      stroke="#75948a"
                      strokeWidth="3"
                      strokeDasharray="16 14"
                      strokeLinecap="round"
                    />

                    {/* Animated Terracotta Orange College Bus */}
                    <motion.g
                      initial={{ x: -48, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ duration: 0.8, delay: 0.2, ease: EASE_OUT }}
                    >
                      <g transform="translate(58, 92)">
                        <rect x="0" y="0" width="234" height="92" rx="18" fill="#df6130" />
                        <rect x="14" y="6" width="206" height="6" rx="3" fill="#ea7e54" />
                        <rect x="16" y="18" width="38" height="32" rx="6" fill="#faf5ef" />
                        <rect x="62" y="18" width="38" height="32" rx="6" fill="#faf5ef" />
                        <rect x="108" y="18" width="38" height="32" rx="6" fill="#faf5ef" />
                        <rect x="154" y="18" width="38" height="32" rx="6" fill="#faf5ef" />
                        <path
                          d="M 200 18 H 222 C 225 18 227 21 227 24 V 50 H 200 V 18 Z"
                          fill="#f5ede4"
                        />
                        <rect x="14" y="61" width="208" height="6" rx="3" fill="#c94f21" />
                        <rect x="226" y="64" width="8" height="10" rx="3" fill="#fde68a" />
                        <circle cx="52" cy="92" r="18" fill="#1b262c" />
                        <circle cx="52" cy="92" r="8" fill="#9ca3af" />
                        <circle cx="182" cy="92" r="18" fill="#1b262c" />
                        <circle cx="182" cy="92" r="8" fill="#9ca3af" />
                      </g>
                    </motion.g>

                    {/* Bus Stop Location Pin with gentle arrival scale */}
                    <motion.g
                      initial={{ scale: 0.75, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.45, delay: 0.42, ease: EASE_OUT }}
                      style={{ transformOrigin: "438px 104px" }}
                    >
                      <g transform="translate(402, 56)">
                        <path
                          d="M36 0C16.1 0 0 16.1 0 36c0 24.4 31.8 60.5 33.2 62a3.7 3.7 0 0 0 5.6 0C40.2 96.5 72 60.4 72 36 72 16.1 55.9 0 36 0Z"
                          fill="#173f35"
                        />
                        <circle cx="36" cy="34" r="14" fill="#df6130" />
                      </g>
                    </motion.g>

                    {/* Waiting Students at Stop */}
                    <g transform="translate(394, 146)">
                      <circle cx="14" cy="10" r="8" fill="#173f35" />
                      <rect x="5" y="21" width="18" height="25" rx="8" fill="#173f35" />
                      <circle cx="44" cy="10" r="8" fill="#df6130" />
                      <rect x="35" y="21" width="18" height="25" rx="8" fill="#df6130" />
                    </g>

                    {/* Campus Gate Signpost */}
                    <g transform="translate(466, 152)">
                      <rect
                        x="0"
                        y="0"
                        width="38"
                        height="32"
                        rx="6"
                        fill="#ffffff"
                        stroke="#d9d6cc"
                        strokeWidth="2"
                      />
                      <rect x="8" y="8" width="10" height="8" rx="1.5" fill="#173f35" />
                      <rect x="20" y="8" width="10" height="8" rx="1.5" fill="#df6130" />
                      <rect x="8" y="18" width="10" height="8" rx="1.5" fill="#df6130" />
                      <rect x="20" y="18" width="10" height="8" rx="1.5" fill="#173f35" />
                    </g>
                  </svg>
                </div>

                {/* Top-Right Floating Live GPS Card */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.35, ease: EASE_OUT }}
                  whileHover={{ y: -3, scale: 1.02 }}
                  className="sm:absolute sm:-top-5 sm:-right-4 mt-3 sm:mt-0 rounded-2xl bg-white/95 backdrop-blur-sm border border-[#e5e2d9] px-4 py-3 shadow-lg shadow-slate-900/10 flex items-center gap-3 cursor-default"
                >
                  <span className="relative w-9 h-9 rounded-full bg-[#df6130]/10 flex items-center justify-center shrink-0">
                    <span className="animate-ping absolute inline-flex h-6 w-6 rounded-full bg-[#df6130]/35" />
                    <Radio className="relative w-4 h-4 text-[#df6130]" />
                  </span>
                  <div>
                    <p className="font-display font-bold text-xs text-[#161b22]">Live GPS</p>
                    <p className="text-[11px] font-medium text-slate-500">
                      Bus 01 – 33 Active Fleet
                    </p>
                  </div>
                </motion.div>

                {/* Bottom-Left Floating Accuracy Card */}
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, delay: 0.45, ease: EASE_OUT }}
                  whileHover={{ y: -3, scale: 1.02 }}
                  className="sm:absolute sm:-bottom-5 sm:-left-4 mt-2.5 sm:mt-0 rounded-2xl bg-white/95 backdrop-blur-sm border border-[#e5e2d9] px-4 py-3 shadow-lg shadow-slate-900/10 flex items-center gap-3 cursor-default"
                >
                  <span className="w-9 h-9 rounded-full bg-[#173f35]/10 flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4 text-[#173f35]" />
                  </span>
                  <div>
                    <p className="font-display font-extrabold text-sm text-[#161b22] tabular-nums">
                      99.8%
                    </p>
                    <p className="text-[11px] font-medium text-slate-500">
                      Code 128 Scan Accuracy
                    </p>
                  </div>
                </motion.div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="py-16 border-t border-[#eae7de] bg-white/75">
          <div className="max-w-6xl mx-auto px-5 sm:px-6 space-y-10">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
              className="max-w-2xl space-y-2"
            >
              <span className="text-xs font-bold uppercase tracking-widest text-[#df6130]">
                Core Capabilities
              </span>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#161b22]">
                Built for Real College Operations at Amrita Sai
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                Every module syncs directly with PostgreSQL &amp; Supabase Realtime—zero manual spreadsheets.
              </p>
            </motion.div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {[
                {
                  icon: ScanLine,
                  iconTone: "bg-[#df6130]/10 text-[#df6130]",
                  title: "Mobile Code 128 Scanner",
                  desc: "Rear-camera barcode scanner with photo verification, Admin Approve/Cancel confirmation, duplicate-scan prevention, and configurable Morning & Evening activation times.",
                },
                {
                  icon: Bus,
                  iconTone: "bg-[#173f35]/10 text-[#173f35]",
                  title: "Real-Time Bus 01–33 GPS",
                  desc: "Drivers share live GPS in one tap from their route start point. Students, staff, and admins see live map pins, ETA to Paritala campus, and live 0 / 50 passenger counts.",
                },
                {
                  icon: FileSpreadsheet,
                  iconTone: "bg-amber-500/10 text-amber-700",
                  title: "Morning & Evening Registers",
                  desc: "Separate 12-month × 31-day Morning and Evening Attendance Registers integrated with the institutional Academic Calendar, ready for instant PDF & Excel download.",
                },
              ].map((card, idx) => {
                const Icon = card.icon;
                return (
                  <motion.div
                    key={card.title}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.35, delay: idx * 0.08, ease: EASE_OUT }}
                    className="group card-premium interactive-card rounded-2xl p-6 space-y-3"
                  >
                    <span
                      className={`w-11 h-11 rounded-xl ${card.iconTone} inline-flex items-center justify-center transition-transform duration-200 group-hover:scale-110`}
                    >
                      <Icon className="w-5 h-5" />
                    </span>
                    <h3 className="font-display font-bold text-lg text-[#161b22]">
                      {card.title}
                    </h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{card.desc}</p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="how-it-works" className="py-16 border-t border-[#eae7de]">
          <div className="max-w-6xl mx-auto px-5 sm:px-6 space-y-10">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.4, ease: EASE_OUT }}
              className="max-w-2xl space-y-2"
            >
              <span className="text-xs font-bold uppercase tracking-widest text-[#173f35]">
                Workflow
              </span>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-[#161b22]">
                From Student Boarding to Live Digital Register in Seconds
              </h2>
            </motion.div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                {
                  step: "01",
                  title: "Student Signs In",
                  desc: "Students sign in via @amritasai.org.in Google account to receive an automatic opaque Code 128 ID card.",
                  icon: QrCode,
                },
                {
                  step: "02",
                  title: "Driver Starts Live GPS",
                  desc: "Driver picks Bus 1–33 on /driver-login, starts live GPS at 0/50 seats, and appears on all campus maps.",
                  icon: MapPin,
                },
                {
                  step: "03",
                  title: "Scheduled Barcode Scan",
                  desc: "During Morning or Evening (4 PM) active windows, staff scan barcodes, click Approve, and mark Present.",
                  icon: Clock,
                },
                {
                  step: "04",
                  title: "Registers & Counts Sync",
                  desc: "Bus seat count increments live, resets to 0/50 when the trip stops, and Morning/Evening registers update automatically.",
                  icon: Users,
                },
              ].map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.step}
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.35, delay: idx * 0.06, ease: EASE_OUT }}
                    className="group card-premium interactive-card rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-xs text-[#df6130]">
                        STEP {item.step}
                      </span>
                      <Icon className="w-4 h-4 text-[#173f35] transition-transform duration-200 group-hover:scale-110" />
                    </div>
                    <h3 className="font-display font-bold text-base text-[#161b22]">
                      {item.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {item.desc}
                    </p>
                  </motion.div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Benefits */}
        <section id="benefits" className="py-16 border-t border-[#eae7de] bg-[#173f35] text-white">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.4, ease: EASE_OUT }}
            className="max-w-6xl mx-auto px-5 sm:px-6 grid md:grid-cols-12 gap-8 items-center"
          >
            <div className="md:col-span-7 space-y-3">
              <span className="text-xs font-bold uppercase tracking-widest text-[#ffb08f]">
                Role-Protected Portals
              </span>
              <h2 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
                Dedicated Experiences for Admin, Staff, Students &amp; Bus Drivers
              </h2>
              <p className="text-sm sm:text-base text-emerald-100/90 leading-relaxed">
                Every role stays isolated via PostgreSQL Row Level Security while sharing real-time
                bus coordinates, boarding occupancy, and verified attendance entries.
              </p>
            </div>
            <div className="md:col-span-5 flex flex-wrap gap-3 md:justify-end">
              <Link
                href="/login"
                className="btn-terracotta group inline-flex items-center gap-2 min-h-[46px] rounded-full font-bold text-sm px-6 py-3.5"
              >
                <span>Open Student / Admin Portal</span>
                <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <Link
                href="/driver-login"
                className="inline-flex items-center min-h-[46px] gap-2 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold text-sm px-5 py-3.5 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
              >
                Driver Portal
              </Link>
            </div>
          </motion.div>
        </section>

        {/* Footer / Contact */}
        <footer id="contact" className="border-t border-[#e5e2d9] bg-[#faf9f6] px-6 py-8">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-600">
            <div className="flex items-center gap-2.5">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/amrita-sai-logo.webp"
                alt="Amrita Sai Logo"
                className="w-7 h-7 rounded-full object-contain bg-white border border-slate-200"
              />
              <span className="font-semibold text-[#161b22]">
                Amrita Sai Institute of Science &amp; Technology • Paritala, Vijayawada
              </span>
            </div>
            <div className="flex items-center gap-5">
              <Link href="/login" className="font-semibold text-[#173f35] hover:underline">
                Portal Sign In
              </Link>
              <Link href="/driver-login" className="font-semibold text-[#df6130] hover:underline">
                Driver Sign In
              </Link>
            </div>
          </div>
        </footer>
      </main>
    </MotionConfig>
  );
}
