import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CampusScan 360 — Smart College Barcode Attendance System",
  description:
    "Automated Code 128 barcode student registration, mobile camera attendance scanning, and live digital college attendance registers.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-[#f4f6f9] text-slate-900">
        {children}
      </body>
    </html>
  );
}
