"use client";

import { useRef } from "react";
import JsBarcode from "jsbarcode";
import { jsPDF } from "jspdf";
import { Download, FileImage, FileText, Printer, User } from "lucide-react";
import {
  Code128Barcode,
  downloadBarcodePng,
  downloadSvgElement,
} from "./Code128Barcode";

interface StudentIdCardProps {
  collegeName: string;
  collegeShortName?: string;
  collegeLogoUrl?: string | null;
  student: {
    student_id: string;
    full_name: string;
    roll_number: string;
    photo_url: string | null;
    year: number;
    section: string;
    department_name: string;
    department_code: string;
    academic_year_label?: string;
  };
  barcodeValue: string;
  showActions?: boolean;
}

async function imageUrlToDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === "string" ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function StudentIdCard({
  collegeName,
  collegeShortName = "Amrita Sai",
  collegeLogoUrl,
  student,
  barcodeValue,
  showActions = true,
}: StudentIdCardProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const resolvedLogoUrl = collegeLogoUrl || "/amrita-sai-logo.png";

  async function handleDownloadPdfIdCard() {
    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: [86, 54], // Standard CR80 ID Card dimensions in mm
    });

    // Header bar
    doc.setFillColor(11, 25, 44);
    doc.rect(0, 0, 86, 13, "F");

    doc.setFillColor(20, 184, 166);
    doc.rect(0, 12.2, 86, 0.8, "F");

    const logoData = await imageUrlToDataUrl(resolvedLogoUrl);
    if (logoData) {
      try {
        doc.addImage(logoData, "PNG", 3.2, 1.6, 9.2, 9.2);
      } catch {
        // Ignore non-embeddable logo formats
      }
    }

    const headerTextX = logoData ? 14.5 : 4;
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.text(collegeName.toUpperCase(), headerTextX, 6, { maxWidth: 68 });
    doc.setFontSize(5.5);
    doc.setTextColor(153, 246, 228);
    doc.text("STUDENT IDENTITY CARD", headerTextX, 10);

    // Photo box
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(4, 15.5, 19, 22, 1.5, 1.5, "FD");

    if (student.photo_url) {
      const imgData = await imageUrlToDataUrl(student.photo_url);
      if (imgData) {
        try {
          doc.addImage(imgData, "JPEG", 4.3, 15.8, 18.4, 21.4);
        } catch {
          // Skip invalid image data
        }
      }
    } else {
      doc.setTextColor(100, 116, 139);
      doc.setFontSize(6);
      doc.text("PHOTO", 13.5, 27, { align: "center" });
    }

    // Student details
    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.text(student.full_name, 26, 18.5, { maxWidth: 56 });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`Student ID: ${student.student_id}`, 26, 23);
    doc.text(`Roll No: ${student.roll_number}`, 26, 26.8);
    doc.text(`Branch: ${student.department_code} — ${student.department_name}`, 26, 30.6, {
      maxWidth: 56,
    });
    doc.text(
      `Year ${student.year} • Section ${student.section}${
        student.academic_year_label ? ` • ${student.academic_year_label}` : ""
      }`,
      26,
      34.4
    );

    // Code 128 Barcode canvas
    const canvas = document.createElement("canvas");
    JsBarcode(canvas, barcodeValue, {
      format: "CODE128",
      lineColor: "#0f172a",
      background: "#ffffff",
      width: 2,
      height: 44,
      displayValue: true,
      fontSize: 11,
      margin: 4,
    });
    const barcodeImg = canvas.toDataURL("image/png");
    doc.addImage(barcodeImg, "PNG", 6, 39, 74, 13);

    doc.save(`ID_Card_${student.student_id}.pdf`);
  }

  return (
    <div className="space-y-4">
      {/* Visual Printable Digital ID Card */}
      <div className="w-full max-w-[420px] mx-auto bg-white rounded-2xl border border-slate-300 shadow-md overflow-hidden print:shadow-none print:border-slate-400">
        {/* Card Header */}
        <div className="bg-[#0b192c] text-white px-5 py-3.5 border-b-4 border-teal-500 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resolvedLogoUrl}
              alt={collegeShortName}
              loading="lazy"
              decoding="async"
              className="w-9 h-9 rounded-full object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="font-display font-bold text-xs uppercase tracking-wide truncate">
                {collegeName}
              </p>
              <p className="text-[10px] text-teal-300 font-semibold tracking-widest uppercase">
                Official Student Identity Card
              </p>
            </div>
          </div>
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-white/10 text-slate-200 shrink-0">
            {student.academic_year_label || "ACADEMIC"}
          </span>
        </div>

        {/* Card Body */}
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="w-20 h-24 sm:w-24 sm:h-28 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
              {student.photo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={student.photo_url}
                  alt={student.full_name}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-10 h-10 text-slate-400" />
              )}
            </div>

            <div className="min-w-0 flex-1 space-y-1.5 text-xs">
              <h3 className="font-display font-extrabold text-base text-slate-900 leading-tight">
                {student.full_name}
              </h3>
              <div className="grid grid-cols-1 gap-1 pt-0.5 text-slate-600">
                <p>
                  <span className="font-semibold text-slate-800">Student ID:</span>{" "}
                  <span className="font-mono">{student.student_id}</span>
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Roll No:</span>{" "}
                  <span className="font-mono">{student.roll_number}</span>
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Branch:</span>{" "}
                  {student.department_code} ({student.department_name})
                </p>
                <p>
                  <span className="font-semibold text-slate-800">Year / Sec:</span>{" "}
                  Year {student.year} • Section {student.section}
                </p>
              </div>
            </div>
          </div>

          {/* Code 128 Barcode Panel */}
          <div className="pt-3 border-t border-dashed border-slate-300 flex flex-col items-center">
            <Code128Barcode
              value={barcodeValue}
              height={54}
              width={1.85}
              svgRefExternal={svgRef}
            />
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      {showActions && (
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center justify-center gap-2.5 no-print">
          <button
            type="button"
            onClick={() => downloadBarcodePng(barcodeValue, `Barcode_${student.student_id}`)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <FileImage className="w-3.5 h-3.5 text-teal-700" />
            Download PNG
          </button>

          <button
            type="button"
            onClick={() =>
              downloadSvgElement(svgRef.current, `Barcode_${student.student_id}`)
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-teal-700" />
            Download SVG
          </button>

          <button
            type="button"
            onClick={handleDownloadPdfIdCard}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-teal-300" />
            Download PDF ID Card
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-slate-600" />
            Print ID Card
          </button>
        </div>
      )}
    </div>
  );
}
