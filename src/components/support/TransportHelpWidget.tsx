"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import {
  Check,
  Copy,
  Headphones,
  MessageCircle,
  PhoneCall,
  X,
} from "lucide-react";

const SUPPORT_PHONE_DISPLAY = "+91 94907 97533";
const SUPPORT_PHONE_TEL = "tel:+919490797533";
const SUPPORT_WHATSAPP_URL =
  "https://wa.me/919490797533?text=Hello%2C%20I%20need%20help%20regarding%20Amrita%20Sai%20College%20Bus%20%26%20Attendance%20Portal.";

export function TransportHelpWidget() {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  async function handleCopyPhone() {
    try {
      await navigator.clipboard.writeText(SUPPORT_PHONE_DISPLAY);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in restricted contexts
    }
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3 no-print">
        <AnimatePresence>
          {open && (
            <motion.div
              role="dialog"
              aria-modal="false"
              aria-label="Transport Helpdesk Contact Popup"
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.96 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className="w-[310px] sm:w-[336px] rounded-3xl bg-white border border-[#e5e2d9] shadow-[0_24px_60px_-15px_rgba(23,63,53,0.3)] overflow-hidden"
            >
              {/* Popup Header */}
              <div className="bg-[#173f35] px-5 py-4 text-white flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-10 h-10 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                    <Headphones className="w-5 h-5 text-[#ffb08f]" />
                  </span>
                  <div>
                    <p className="font-display font-bold text-sm tracking-tight">
                      Transport Helpdesk
                    </p>
                    <p className="text-[11px] text-emerald-100/85">
                      Amrita Sai Bus &amp; Portal Support
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close help popup"
                  className="p-1.5 rounded-xl text-emerald-100/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Popup Body */}
              <div className="p-4 space-y-3 bg-[#faf9f6]">
                <div className="rounded-2xl bg-white border border-[#e5e2d9] px-4 py-3 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Helpline Number
                    </p>
                    <p className="font-mono font-bold text-sm text-[#161b22] mt-0.5">
                      {SUPPORT_PHONE_DISPLAY}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyPhone()}
                    aria-label="Copy transport helpline number"
                    className="inline-flex items-center gap-1 rounded-xl border border-[#e5e2d9] bg-[#faf9f6] hover:bg-[#efede6] px-2.5 py-1.5 text-[11px] font-semibold text-[#173f35] transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy
                      </>
                    )}
                  </button>
                </div>

                {/* WhatsApp Integration CTA */}
                <a
                  href={SUPPORT_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group w-full min-h-[46px] rounded-2xl bg-[#16a34a] hover:bg-[#15803d] text-white px-4 py-3 flex items-center justify-between gap-3 font-semibold text-sm shadow-md shadow-emerald-600/20 transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.98]"
                >
                  <span className="flex items-center gap-2.5">
                    <MessageCircle className="w-5 h-5 shrink-0 transition-transform duration-200 group-hover:scale-110" />
                    <span>Message on WhatsApp</span>
                  </span>
                  <span className="text-[11px] font-mono bg-white/20 px-2 py-0.5 rounded-full">
                    Chat
                  </span>
                </a>

                {/* Direct Call Integration CTA */}
                <a
                  href={SUPPORT_PHONE_TEL}
                  className="btn-terracotta group w-full min-h-[46px] rounded-2xl px-4 py-3 flex items-center justify-between gap-3 font-semibold text-sm"
                >
                  <span className="flex items-center gap-2.5">
                    <PhoneCall className="w-5 h-5 shrink-0 transition-transform duration-200 group-hover:rotate-12" />
                    <span>Call Helpdesk Now</span>
                  </span>
                  <span className="text-[11px] font-mono bg-white/20 px-2 py-0.5 rounded-full">
                    Call
                  </span>
                </a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Floating Trigger Button */}
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          aria-label={open ? "Close transport contact popup" : "Contact transport desk via WhatsApp or Call"}
          className="btn-pine group inline-flex items-center gap-2.5 min-h-[50px] rounded-full px-4 sm:px-5 py-3 text-sm font-bold shadow-[0_12px_30px_-8px_rgba(23,63,53,0.55)] border border-white/15"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#ffb08f] opacity-80" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#df6130]" />
          </span>
          <MessageCircle className="w-4 h-4 text-[#ffb08f] transition-transform duration-200 group-hover:scale-110" />
          <span className="hidden sm:inline">Help • Call / WhatsApp</span>
          <span className="sm:hidden">Help</span>
        </button>
      </div>
    </MotionConfig>
  );
}
