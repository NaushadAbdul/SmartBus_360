import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { TransportHelpWidget } from "@/components/support/TransportHelpWidget";

export default async function UnauthorizedPage(
  props: PageProps<"/unauthorized">
) {
  const search = await props.searchParams;
  const isDomainBlocked = search.reason === "student-domain";
  const isTransportBlocked = search.reason === "not-transport-enrolled";

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#faf9f6] px-4">
      <div className="max-w-md w-full bg-white rounded-3xl border border-[#e6e3da] shadow-lg p-8 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-7 h-7" />
        </div>
        <h1 className="font-display font-bold text-2xl text-slate-900">
          {isDomainBlocked
            ? "Institutional Email Required"
            : isTransportBlocked
              ? "Transport Enrollment Required"
              : "Access Restricted"}
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          {isDomainBlocked
            ? "Personal email accounts are not allowed. Students must sign in using an official @amritasai.org.in college email address."
            : isTransportBlocked
              ? "Only students enrolled in College Bus Transport Management are permitted to access the Student Portal."
              : "You do not have permission to view this portal or administrative tool. Every route and API endpoint enforces strict server-side role verification."}
        </p>
        <div className="pt-2 flex flex-wrap justify-center gap-3">
          <Link
            href={isDomainBlocked || isTransportBlocked ? "/login" : "/"}
            className="btn-pine inline-flex items-center gap-2 rounded-full font-semibold text-sm px-6 py-2.5"
          >
            <ArrowLeft className="w-4 h-4" />
            {isDomainBlocked || isTransportBlocked ? "Back to Sign In" : "Return to My Dashboard"}
          </Link>
        </div>
      </div>
      <TransportHelpWidget />
    </div>
  );
}
