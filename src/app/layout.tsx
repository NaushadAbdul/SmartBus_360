import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Amrita Sai — Smart Attendance & Bus Tracking System",
  description:
    "Amrita Sai Institute of Science & Technology automated Code 128 barcode attendance, digital registers, and live campus bus GPS tracking.",
  icons: {
    icon: "/amrita-sai-logo.png",
    apple: "/amrita-sai-logo.png",
  },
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
