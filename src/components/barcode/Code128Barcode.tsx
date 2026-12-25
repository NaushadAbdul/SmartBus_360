"use client";

import { useEffect, useRef } from "react";
import JsBarcode from "jsbarcode";

interface Code128BarcodeProps {
  value: string;
  height?: number;
  width?: number;
  displayValue?: boolean;
  className?: string;
  svgRefExternal?: React.RefObject<SVGSVGElement | null>;
}

export function Code128Barcode({
  value,
  height = 68,
  width = 2,
  displayValue = true,
  className = "",
  svgRefExternal,
}: Code128BarcodeProps) {
  const internalRef = useRef<SVGSVGElement | null>(null);
  const targetRef = svgRefExternal ?? internalRef;

  useEffect(() => {
    if (!targetRef.current || !value) return;
    try {
      JsBarcode(targetRef.current, value, {
        format: "CODE128",
        lineColor: "#0f172a",
        background: "#ffffff",
        width,
        height,
        displayValue,
        font: "JetBrains Mono, monospace",
        fontSize: 13,
        textMargin: 6,
        margin: 10,
      });
    } catch {
      // Invalid barcode payload fallback
    }
  }, [value, height, width, displayValue, targetRef]);

  return (
    <svg
      ref={targetRef}
      className={`max-w-full h-auto bg-white rounded-lg ${className}`}
      aria-label={`Code 128 barcode ${value}`}
    />
  );
}

export function downloadSvgElement(svgEl: SVGSVGElement | null, filename: string) {
  if (!svgEl) return;
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svgEl);
  const blob = new Blob([svgStr], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".svg") ? filename : `${filename}.svg`;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadBarcodePng(value: string, filename: string) {
  const canvas = document.createElement("canvas");
  JsBarcode(canvas, value, {
    format: "CODE128",
    lineColor: "#0f172a",
    background: "#ffffff",
    width: 3,
    height: 90,
    displayValue: true,
    font: "monospace",
    fontSize: 16,
    textMargin: 8,
    margin: 16,
  });

  const url = canvas.toDataURL("image/png");
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".png") ? filename : `${filename}.png`;
  a.click();
}
