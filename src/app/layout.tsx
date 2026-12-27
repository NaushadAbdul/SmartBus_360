import type { Metadata } from "next";
import {
  Bricolage_Grotesque,
  Plus_Jakarta_Sans,
  JetBrains_Mono,
} from "next/font/google";
import "./globals.css";

const displayFont = Bricolage_Grotesque({
  subsets: ["latin"],
  variable: "--font-display-loaded",
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

const sansFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans-loaded",
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

const monoFont = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono-loaded",
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "SMARTBUS-360 — Smart College Bus & Attendance System",
  description:
    "SMARTBUS-360 for Amrita Sai Institute of Science & Technology — automated Code 128 barcode attendance, digital registers, and live campus bus GPS tracking.",
  icons: {
    icon: "/amrita-sai-logo.png",
    apple: "/amrita-sai-logo.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`h-full antialiased ${displayFont.variable} ${sansFont.variable} ${monoFont.variable}`}
    >
      <body className="min-h-full flex flex-col bg-[#f5f6fa] text-slate-900 selection:bg-teal-500/20 selection:text-teal-950">
        {children}
      </body>
    </html>
  );
}
