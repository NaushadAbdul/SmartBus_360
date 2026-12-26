"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { BrowserMultiFormatReader } from "@zxing/browser";
import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import {
  Camera,
  CameraOff,
  Flashlight,
  SwitchCamera,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  User,
  Keyboard,
  Loader2,
  ShieldCheck,
  Clock,
  Check,
  X,
  Upload,
  Volume2,
  VolumeX,
  Copy,
  Trash2,
  Image as ImageIcon,
  ZoomIn,
  Bus,
  Power,
} from "lucide-react";
import type { AttendanceSession, BusWithRelations } from "@/types/database";
import { formatISTDateTime, getISTDateString } from "@/lib/utils/ist-date";
import {
  formatHm12h,
  type BarcodeWindowStatus,
} from "@/lib/utils/barcode-schedule";

interface ScanApiStudent {
  id: string;
  student_id: string;
  full_name: string;
  roll_number: string;
  photo_url: string | null;
  department_code: string;
  department_name: string;
  year: number;
  semester: number;
  section: string;
  status: string;
}

interface PendingApproval {
  barcode_value: string;
  barcode_format: string;
  scan_source: "CAMERA" | "MANUAL_BARCODE" | "MANUAL_STUDENT_ID";
  session_id: string;
  session_name: string;
  server_date: string;
  server_time: string;
  student: ScanApiStudent;
}

interface ScanApiResponse {
  ok: boolean;
  code:
    | "READY_TO_APPROVE"
    | "SUCCESS"
    | "DUPLICATE"
    | "INVALID_BARCODE"
    | "STUDENT_INACTIVE"
    | "NOT_FOUND"
    | "SESSION_INACTIVE"
    | "BARCODE_INACTIVE"
    | "RATE_LIMITED"
    | "ERROR";
  message: string;
  barcode_status?: BarcodeWindowStatus;
  barcode_value?: string;
  scan_source?: "CAMERA" | "MANUAL_BARCODE" | "MANUAL_STUDENT_ID";
  session_id?: string;
  session_name?: string;
  server_date?: string;
  server_time?: string;
  student?: ScanApiStudent;
  attendance?: {
    id: string;
    attendance_date: string;
    marked_at: string;
    status: string;
    session_name: string;
  };
}

interface MobileBarcodeScannerProps {
  sessions: AttendanceSession[];
  todayIST: string;
  buses?: BusWithRelations[];
  initialBarcodeStatus?: BarcodeWindowStatus | null;
}

function playBeepSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1100, ctx.currentTime);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
  } catch {
    // Ignore Web Audio autoplay blocks
  }
}

type NativeBarcodeResult = { rawValue?: string; format?: string };
type NativeBarcodeDetector = {
  detect: (source: ImageBitmapSource) => Promise<NativeBarcodeResult[]>;
};
type NativeBarcodeDetectorCtor = {
  new (options?: { formats?: string[] }): NativeBarcodeDetector;
  getSupportedFormats?: () => Promise<string[]>;
};

async function createNativeCode128Detector(): Promise<NativeBarcodeDetector | null> {
  if (typeof window === "undefined") return null;
  const Ctor = (window as unknown as { BarcodeDetector?: NativeBarcodeDetectorCtor })
    .BarcodeDetector;
  if (!Ctor) return null;
  try {
    if (typeof Ctor.getSupportedFormats === "function") {
      const supported = await Ctor.getSupportedFormats();
      if (!supported.includes("code_128")) return null;
    }
    return new Ctor({ formats: ["code_128"] });
  } catch {
    return null;
  }
}

function createCode128Reader() {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.CODE_128]);
  hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints);
}

/**
 * Adaptive min/max grayscale binarization on a small ROI canvas.
 * Turns dim or glare-washed LCD/phone screen barcodes into crisp black bars on white.
 */
function boostBarcodeContrast(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number
) {
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const len = data.length;
  let minL = 255;
  let maxL = 0;

  for (let i = 0; i < len; i += 4) {
    const luma = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    if (luma < minL) minL = luma;
    if (luma > maxL) maxL = luma;
  }

  const range = Math.max(16, maxL - minL);
  const threshold = minL + range * 0.48;

  for (let i = 0; i < len; i += 4) {
    const luma = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    const v = luma < threshold ? 0 : 255;
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
}

/**
 * Decodes a barcode image client-side with native BarcodeDetector + contrast boost + rotation fallback.
 */
async function decodeBarcodeFromFile(
  file: File
): Promise<{ text: string; format: string; previewUrl: string }> {
  const objectUrl = URL.createObjectURL(file);

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Could not load selected image file."));
    el.src = objectUrl;
  });

  const nativeDetector = await createNativeCode128Detector();
  if (nativeDetector) {
    try {
      const nativeHits = await nativeDetector.detect(img);
      const hitText = nativeHits[0]?.rawValue?.trim();
      if (hitText) {
        return {
          text: hitText,
          format: "CODE_128",
          previewUrl: objectUrl,
        };
      }
    } catch {
      // Fallback to canvas/ZXing passes below
    }
  }

  const reader = createCode128Reader();
  const attempts: { angle: number; scale: number; boost: boolean }[] = [
    { angle: 0, scale: 1, boost: false },
    { angle: 0, scale: 1, boost: true },
    { angle: 0, scale: 2, boost: false },
    { angle: 90, scale: 1, boost: false },
    { angle: 270, scale: 1, boost: false },
  ];

  for (const attempt of attempts) {
    const canvas = document.createElement("canvas");
    const pad = 40;
    const baseW = Math.max(300, Math.min(1600, Math.round(img.naturalWidth * attempt.scale)));
    const baseH = Math.max(120, Math.min(1600, Math.round(img.naturalHeight * attempt.scale)));
    const rotated = attempt.angle === 90 || attempt.angle === 270;

    canvas.width = (rotated ? baseH : baseW) + pad * 2;
    canvas.height = (rotated ? baseW : baseH) + pad * 2;

    const ctx = canvas.getContext("2d", { willReadFrequently: attempt.boost });
    if (!ctx) continue;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((attempt.angle * Math.PI) / 180);
    ctx.drawImage(img, -baseW / 2, -baseH / 2, baseW, baseH);
    ctx.restore();

    if (attempt.boost) {
      boostBarcodeContrast(ctx, canvas.width, canvas.height);
    }

    try {
      const result = reader.decodeFromCanvas(canvas);
      const text = result.getText().trim();
      if (text) {
        return {
          text,
          format: BarcodeFormat[result.getBarcodeFormat()] || "CODE_128",
          previewUrl: objectUrl,
        };
      }
    } catch {
      // Try next scale/rotation/contrast pass
    }
  }

  URL.revokeObjectURL(objectUrl);
  throw new Error(
    "No readable Code 128 barcode detected in that image. Ensure the barcode bars are clear and unblurred."
  );
}

export function MobileBarcodeScanner({
  sessions,
  todayIST,
  buses: initialBuses = [],
  initialBarcodeStatus = null,
}: MobileBarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activeStreamRef = useRef<MediaStream | null>(null);
  const roiCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const scanLoopActiveRef = useRef(false);
  const isStartingRef = useRef(false);
  const scanningRef = useRef(false);
  const submittingScanRef = useRef(false);
  const pendingApprovalRef = useRef<PendingApproval | null>(null);
  const lastDecodedRef = useRef<{ value: string; timestamp: number }>({
    value: "",
    timestamp: 0,
  });

  const matchedScheduledSession = (() => {
    const code = initialBarcodeStatus?.matchedSessionCode;
    if (code === "EVENING") {
      return sessions.find(
        (s) =>
          s.code.toUpperCase() === "EVENING" ||
          s.code.toUpperCase() === "AFTERNOON" ||
          /evening|afternoon/i.test(s.name)
      );
    }
    if (code === "MORNING") {
      return sessions.find(
        (s) => s.code.toUpperCase() === "MORNING" || /morning/i.test(s.name)
      );
    }
    return undefined;
  })();

  const defaultSessionId =
    matchedScheduledSession?.id ??
    sessions.find((s) => s.is_default)?.id ??
    sessions[0]?.id ??
    "";

  const [scanTab, setScanTab] = useState<"CAMERA" | "UPLOAD">("CAMERA");
  const [barcodeWindowStatus, setBarcodeWindowStatus] = useState<BarcodeWindowStatus | null>(
    initialBarcodeStatus
  );
  const [selectedSessionId, setSelectedSessionId] = useState(defaultSessionId);
  const [currentDateIST, setCurrentDateIST] = useState(todayIST);
  const [buses, setBuses] = useState<BusWithRelations[]>(initialBuses);
  const [selectedBusId, setSelectedBusId] = useState<string>(() => {
    if (typeof window !== "undefined") {
      const saved = window.localStorage.getItem("campusscan_scanner_bus_id") || "";
      if (saved && initialBuses.some((b) => b.id === saved)) return saved;
    }
    return "";
  });
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [scanning, setScanning] = useState(false);
  const [starting, setStarting] = useState(false);
  const [scanEngineMode, setScanEngineMode] = useState<"NATIVE" | "ZXING">("ZXING");
  const [focusSupported, setFocusSupported] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number } | null>(
    null
  );
  const [zoomValue, setZoomValue] = useState<number>(1);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Image upload / drag-drop state
  const [dragOver, setDragOver] = useState(false);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const [uploadedDecodeError, setUploadedDecodeError] = useState<string | null>(null);
  const [decodingImage, setDecodingImage] = useState(false);
  const [lastDecodedToken, setLastDecodedToken] = useState<{
    value: string;
    format: string;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState(false);

  const [manualInput, setManualInput] = useState("");
  const [manualMode, setManualMode] = useState<"STUDENT_ID" | "BARCODE">("STUDENT_ID");
  const [submittingScan, setSubmittingScan] = useState(false);
  const [pendingApproval, setPendingApproval] = useState<PendingApproval | null>(null);
  const [approving, setApproving] = useState(false);
  const [lastResult, setLastResult] = useState<ScanApiResponse | null>(null);
  const [recentHistory, setRecentHistory] = useState<ScanApiResponse[]>([]);

  useEffect(() => {
    pendingApprovalRef.current = pendingApproval;
  }, [pendingApproval]);

  useEffect(() => {
    submittingScanRef.current = submittingScan;
  }, [submittingScan]);

  const releaseCamera = useCallback(() => {
    scanLoopActiveRef.current = false;
    scanningRef.current = false;
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }

    if (activeStreamRef.current) {
      activeStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      activeStreamRef.current = null;
    }

    if (videoRef.current) {
      const stream = videoRef.current.srcObject as MediaStream | null;
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
      videoRef.current.srcObject = null;
    }

    setScanning(false);
    setFocusSupported(false);
    setTorchSupported(false);
    setTorchOn(false);
    setZoomRange(null);
  }, []);

  useEffect(() => {
    const onHide = () => releaseCamera();
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      releaseCamera();
    };
  }, [releaseCamera]);

  // Refresh bus onboard counts and IST date on tab wake or 24-hour IST midnight rollover
  useEffect(() => {
    const syncDailyBusCounts = async () => {
      const nowIst = getISTDateString();
      setCurrentDateIST(nowIst);
      const res = await fetch("/api/buses", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const data = (await res.json()) as {
        buses?: BusWithRelations[];
        todayIST?: string;
      };
      if (data.buses) setBuses(data.buses);
      if (data.todayIST) setCurrentDateIST(data.todayIST);
    };

    const onWake = () => {
      if (document.visibilityState === "visible") {
        void syncDailyBusCounts();
      }
    };

    const timer = window.setInterval(() => {
      if (getISTDateString() !== currentDateIST) {
        void syncDailyBusCounts();
      }
    }, 30000);

    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [currentDateIST]);

  /**
   * Step 1: Verify barcode against PostgreSQL WITHOUT recording attendance yet.
   * Opens the Approve / Cancel verification popup if student is active & unmarked.
   */
  const verifyScannedBarcode = useCallback(
    async (
      value: string,
      scanSource: "CAMERA" | "MANUAL_BARCODE" | "MANUAL_STUDENT_ID",
      lookupByStudentId: boolean,
      detectedFormat = "CODE_128"
    ) => {
      if (!selectedSessionId) {
        setLastResult({
          ok: false,
          code: "SESSION_INACTIVE",
          message: "Please select an active attendance session first.",
        });
        return;
      }

      setLastDecodedToken({ value, format: detectedFormat });
      setSubmittingScan(true);
      try {
        const res = await fetch("/api/attendance/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            barcode_value: value,
            session_id: selectedSessionId,
            scan_source: scanSource,
            lookup_by_student_id: lookupByStudentId,
            bus_id: selectedBusId || null,
          }),
        });

        const data = (await res.json()) as ScanApiResponse;
        if (data.barcode_status) {
          setBarcodeWindowStatus(data.barcode_status);
        }

        if (
          data.ok &&
          data.code === "READY_TO_APPROVE" &&
          data.student &&
          data.barcode_value
        ) {
          setPendingApproval({
            barcode_value: data.barcode_value,
            barcode_format: detectedFormat,
            scan_source: scanSource,
            session_id: data.session_id || selectedSessionId,
            session_name: data.session_name || "Attendance Session",
            server_date: data.server_date || todayIST,
            server_time: data.server_time || "",
            student: data.student,
          });
        } else {
          setLastResult(data);
          setRecentHistory((prev) => [data, ...prev].slice(0, 12));
        }
      } catch {
        setLastResult({
          ok: false,
          code: "ERROR",
          message: "Network connection error while verifying barcode.",
        });
      } finally {
        setSubmittingScan(false);
      }
    },
    [selectedBusId, selectedSessionId, todayIST]
  );

  const handleImageFile = useCallback(
    async (file: File) => {
      setUploadedDecodeError(null);
      setDecodingImage(true);
      try {
        const decoded = await decodeBarcodeFromFile(file);
        if (uploadedPreviewUrl) {
          URL.revokeObjectURL(uploadedPreviewUrl);
        }
        setUploadedPreviewUrl(decoded.previewUrl);
        if (soundEnabled) playBeepSound();
        await verifyScannedBarcode(
          decoded.text,
          "MANUAL_BARCODE",
          false,
          decoded.format
        );
      } catch (err) {
        setUploadedDecodeError(
          err instanceof Error ? err.message : "Unable to decode barcode from image."
        );
      } finally {
        setDecodingImage(false);
      }
    },
    [soundEnabled, uploadedPreviewUrl, verifyScannedBarcode]
  );

  // Support Ctrl+V clipboard image paste (inspired by online barcode scanners)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            setScanTab("UPLOAD");
            releaseCamera();
            void handleImageFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleImageFile, releaseCamera]);

  function handleBusSelect(busId: string) {
    setSelectedBusId(busId);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("campusscan_scanner_bus_id", busId);
    }
  }

  /**
   * Step 2: Admin clicks Approve -> commit PRESENT to PostgreSQL & update dashboards/register.
   */
  async function handleApproveAttendance() {
    if (!pendingApproval) return;
    setApproving(true);
    try {
      const idemKey = `scan-${pendingApproval.barcode_value}-${pendingApproval.session_id}-${pendingApproval.server_date}-${selectedBusId || "gate"}`;
      const res = await fetch("/api/attendance/scan", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idemKey,
        },
        body: JSON.stringify({
          barcode_value: pendingApproval.barcode_value,
          session_id: pendingApproval.session_id,
          scan_source: pendingApproval.scan_source,
          lookup_by_student_id: false,
          bus_id: selectedBusId || null,
        }),
      });
      const data = (await res.json()) as ScanApiResponse;
      if (data.barcode_status) {
        setBarcodeWindowStatus(data.barcode_status);
      }
      if (data.code === "SUCCESS" && selectedBusId) {
        const fleetRes = await fetch("/api/buses", { cache: "no-store" }).catch(() => null);
        if (fleetRes?.ok) {
          const fleetJson = (await fleetRes.json()) as { buses?: BusWithRelations[] };
          if (fleetJson.buses) setBuses(fleetJson.buses);
        } else {
          setBuses((prev) =>
            prev.map((b) =>
              b.id === selectedBusId
                ? { ...b, boarded_count: (b.boarded_count ?? 0) + 1 }
                : b
            )
          );
        }
      }
      setLastResult(data);
      setRecentHistory((prev) => [data, ...prev].slice(0, 12));
      setPendingApproval(null);
      lastDecodedRef.current = { value: pendingApproval.barcode_value, timestamp: Date.now() };
    } catch {
      setLastResult({
        ok: false,
        code: "ERROR",
        message: "Network connection error while saving attendance.",
      });
      setPendingApproval(null);
    } finally {
      setApproving(false);
    }
  }

  function handleCancelApproval() {
    setPendingApproval(null);
    lastDecodedRef.current = { value: "", timestamp: 0 };
  }

  const decodeVideoWithZxing = useCallback(
    (
      video: HTMLVideoElement,
      reader: BrowserMultiFormatReader,
      mode: "ROI_RAW" | "ROI_CONTRAST" | "FULL_RAW"
    ): { text: string; format: string } | null => {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) return null;

      let canvas = roiCanvasRef.current;
      if (!canvas) {
        canvas = document.createElement("canvas");
        roiCanvasRef.current = canvas;
      }

      const sx = mode === "FULL_RAW" ? 0 : Math.round(vw * 0.06);
      const sy = mode === "FULL_RAW" ? 0 : Math.round(vh * 0.2);
      const sw = mode === "FULL_RAW" ? vw : Math.round(vw * 0.88);
      const sh = mode === "FULL_RAW" ? vh : Math.round(vh * 0.6);

      const scale = Math.min(1, 960 / Math.max(1, sw));
      const drawW = Math.max(320, Math.round(sw * scale));
      const drawH = Math.max(160, Math.round(sh * scale));
      const pad = 24;

      if (canvas.width !== drawW + pad * 2 || canvas.height !== drawH + pad * 2) {
        canvas.width = drawW + pad * 2;
        canvas.height = drawH + pad * 2;
      }

      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return null;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(video, sx, sy, sw, sh, pad, pad, drawW, drawH);

      if (mode === "ROI_CONTRAST") {
        boostBarcodeContrast(ctx, canvas.width, canvas.height);
      }

      try {
        const result = reader.decodeFromCanvas(canvas);
        const text = result.getText().trim();
        if (!text) return null;
        return {
          text,
          format: BarcodeFormat[result.getBarcodeFormat()] || "CODE_128",
        };
      } catch {
        return null;
      }
    },
    []
  );

  const handleCameraHit = useCallback(
    (text: string, format: string) => {
      if (pendingApprovalRef.current || submittingScanRef.current) return;
      const now = Date.now();
      if (
        lastDecodedRef.current.value === text &&
        now - lastDecodedRef.current.timestamp < 2200
      ) {
        return;
      }
      lastDecodedRef.current = { value: text, timestamp: now };
      submittingScanRef.current = true;
      if (soundEnabled) playBeepSound();
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(60);
      }
      void verifyScannedBarcode(text, "CAMERA", false, format);
    },
    [soundEnabled, verifyScannedBarcode]
  );

  const triggerManualFocus = useCallback(async () => {
    const track = activeStreamRef.current?.getVideoTracks()[0];
    if (!track || !focusSupported) return;
    try {
      await track.applyConstraints({
        advanced: [{ focusMode: "single-shot" } as MediaTrackConstraintSet],
      });
      setTimeout(() => {
        track
          .applyConstraints({
            advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
          })
          .catch(() => null);
      }, 450);
    } catch {
      // Ignore if device rejects single-shot focus
    }
  }, [focusSupported]);

  const startScanner = useCallback(
    async (preferredDeviceId?: string) => {
      if (isStartingRef.current || scanningRef.current) return;
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "Camera API unavailable. Ensure HTTPS is active or switch to the Upload Image tab."
        );
        return;
      }

      isStartingRef.current = true;
      setStarting(true);
      setCameraError(null);

      try {
        const videoConstraints: MediaTrackConstraints = {
          width: { ideal: 1920, min: 640 },
          height: { ideal: 1080, min: 480 },
        };
        if (preferredDeviceId) {
          videoConstraints.deviceId = { exact: preferredDeviceId };
        } else {
          videoConstraints.facingMode = { ideal: "environment" };
        }

        let stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraints,
          audio: false,
        });

        const allInputs = (await navigator.mediaDevices.enumerateDevices()).filter(
          (d) => d.kind === "videoinput"
        );
        setDevices(allInputs);

        let videoTrack = stream.getVideoTracks()[0];
        let activeId = videoTrack?.getSettings()?.deviceId || "";
        const activeFacing = videoTrack?.getSettings()?.facingMode;

        // Only switch if no explicit device was requested and browser picked a non-rear camera
        if (!preferredDeviceId && activeFacing !== "environment" && allInputs.length > 1) {
          const rear = allInputs.find((d) => /back|rear|environment/i.test(d.label));
          if (rear && rear.deviceId !== activeId) {
            stream.getTracks().forEach((t) => t.stop());
            stream = await navigator.mediaDevices.getUserMedia({
              video: {
                deviceId: { exact: rear.deviceId },
                width: { ideal: 1920, min: 640 },
                height: { ideal: 1080, min: 480 },
              },
              audio: false,
            });
            videoTrack = stream.getVideoTracks()[0];
            activeId = rear.deviceId;
          }
        }

        if (activeId) setSelectedDeviceId(activeId);
        activeStreamRef.current = stream;

        const videoEl = videoRef.current;
        if (!videoEl) {
          throw new Error("Camera preview element unavailable.");
        }

        videoEl.srcObject = stream;
        await videoEl.play();

        if (videoTrack && typeof videoTrack.getCapabilities === "function") {
          const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
            focusMode?: string[];
            torch?: boolean;
            zoom?: { min: number; max: number; step: number };
          };
          const supportsContinuousFocus = Boolean(
            caps?.focusMode?.includes("continuous")
          );
          setFocusSupported(
            Boolean(caps?.focusMode && caps.focusMode.length > 0)
          );
          if (supportsContinuousFocus) {
            await videoTrack
              .applyConstraints({
                advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet],
              })
              .catch(() => null);
          }

          setTorchSupported(Boolean(caps?.torch));
          if (caps?.zoom && typeof caps.zoom.min === "number") {
            setZoomRange({
              min: caps.zoom.min,
              max: caps.zoom.max,
              step: caps.zoom.step || 0.1,
            });
            setZoomValue(caps.zoom.min);
          }
        }

        let nativeDetector = await createNativeCode128Detector();
        const zxReader = createCode128Reader();
        setScanEngineMode(nativeDetector ? "NATIVE" : "ZXING");

        scanningRef.current = true;
        scanLoopActiveRef.current = true;
        setScanning(true);

        let tick = 0;
        const scheduleNext = (delayMs: number) => {
          if (!scanLoopActiveRef.current) return;
          scanTimerRef.current = window.setTimeout(runTick, delayMs);
        };

        const runTick = async () => {
          if (!scanLoopActiveRef.current) return;
          const v = videoRef.current;
          if (
            !v ||
            v.readyState < 2 ||
            v.videoWidth === 0 ||
            pendingApprovalRef.current ||
            submittingScanRef.current
          ) {
            scheduleNext(100);
            return;
          }

          tick += 1;

          if (nativeDetector) {
            try {
              const hits = await nativeDetector.detect(v);
              const hitText = hits[0]?.rawValue?.trim();
              if (hitText) {
                handleCameraHit(hitText, "CODE_128");
                scheduleNext(120);
                return;
              }
            } catch {
              // Fall back cleanly to ZXing if native detector fails on a browser
              nativeDetector = null;
              setScanEngineMode("ZXING");
            }

            if (tick % 4 === 0) {
              const zHit = decodeVideoWithZxing(v, zxReader, "ROI_CONTRAST");
              if (zHit) {
                handleCameraHit(zHit.text, zHit.format);
                scheduleNext(120);
                return;
              }
            }

            scheduleNext(50);
            return;
          }

          // Pure-JS ZXing path (iOS Safari / Firefox): fast center ROI + contrast boost
          const mode: "ROI_RAW" | "ROI_CONTRAST" | "FULL_RAW" =
            tick % 5 === 0
              ? "FULL_RAW"
              : tick % 2 === 1
                ? "ROI_CONTRAST"
                : "ROI_RAW";
          const hit = decodeVideoWithZxing(v, zxReader, mode);
          if (hit) {
            handleCameraHit(hit.text, hit.format);
            scheduleNext(120);
            return;
          }

          scheduleNext(70);
        };

        scheduleNext(60);
      } catch (err) {
        releaseCamera();
        const msg = err instanceof Error ? err.message : String(err);
        if (/Permission|NotAllowed|denied/i.test(msg)) {
          setCameraError(
            "Camera permission denied. Allow camera access or use the Upload Image / Manual Fallback below."
          );
        } else if (/NotFound|DevicesNotFound|Requested device not found/i.test(msg)) {
          setCameraError(
            "No camera device detected. Use the Upload Image tab or Manual Student ID Entry."
          );
        } else {
          setCameraError(`Unable to start camera: ${msg}`);
        }
      } finally {
        setStarting(false);
        isStartingRef.current = false;
      }
    },
    [decodeVideoWithZxing, handleCameraHit, releaseCamera]
  );

  async function toggleTorch() {
    const stream = activeStreamRef.current;
    const track = stream?.getVideoTracks()[0];
    if (!track) return;
    try {
      const next = !torchOn;
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  }

  async function handleZoomChange(val: number) {
    setZoomValue(val);
    const track = activeStreamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({
        advanced: [{ zoom: val } as MediaTrackConstraintSet],
      });
    } catch {
      // Ignore unsupported zoom constraint
    }
  }

  async function flipCamera() {
    if (devices.length < 2) return;
    const idx = devices.findIndex((d) => d.deviceId === selectedDeviceId);
    const nextDevice = devices[(idx + 1) % devices.length];
    releaseCamera();
    await startScanner(nextDevice.deviceId);
  }

  async function handleDeviceChange(newDeviceId: string) {
    setSelectedDeviceId(newDeviceId);
    if (scanning) {
      releaseCamera();
      await startScanner(newDeviceId);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = manualInput.trim();
    if (!cleaned) return;
    await verifyScannedBarcode(
      cleaned,
      manualMode === "STUDENT_ID" ? "MANUAL_STUDENT_ID" : "MANUAL_BARCODE",
      manualMode === "STUDENT_ID",
      "MANUAL"
    );
    setManualInput("");
  }

  async function copyDecodedToken() {
    if (!lastDecodedToken) return;
    try {
      await navigator.clipboard.writeText(lastDecodedToken.value);
      setCopiedToken(true);
      setTimeout(() => setCopiedToken(false), 1500);
    } catch {
      // Ignore clipboard failure
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display font-bold text-2xl text-slate-900">
            Smart Barcode Attendance Scanner
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Official Server Date:{" "}
            <span className="font-mono font-semibold text-slate-700">{currentDateIST}</span>{" "}
            (Asia/Kolkata) • Scan via Camera, Upload/Paste Barcode Image, or Enter ID
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSoundEnabled((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold cursor-pointer ${
              soundEnabled
                ? "border-teal-300 bg-teal-50 text-teal-800"
                : "border-slate-300 bg-white text-slate-600"
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            Beep {soundEnabled ? "On" : "Off"}
          </button>

          <select
            value={selectedSessionId}
            onChange={(e) => setSelectedSessionId(e.target.value)}
            aria-label="Attendance session"
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800"
          >
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.code})
              </option>
            ))}
          </select>

          {buses.length > 0 && (
            <select
              value={selectedBusId}
              onChange={(e) => handleBusSelect(e.target.value)}
              aria-label="Bus boarding assignment"
              className="rounded-xl border border-teal-300 bg-teal-50 px-3.5 py-2.5 text-sm font-semibold text-teal-900"
            >
              <option value="">Campus Gate (No Bus)</option>
              {buses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.bus_number} ({b.boarded_count ?? 0}/{b.capacity ?? 50} onboard)
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {barcodeWindowStatus && (
        <div
          className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
            barcodeWindowStatus.isActive
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-amber-50 border-amber-300 text-amber-900"
          }`}
        >
          <div className="flex items-start gap-2.5 text-xs">
            <Power className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold">{barcodeWindowStatus.statusLabel}</span>
              <span className="mx-1.5 opacity-60">•</span>
              <span>
                Morning {formatHm12h(barcodeWindowStatus.morningStart)}–
                {formatHm12h(barcodeWindowStatus.morningEnd)} | Evening{" "}
                {formatHm12h(barcodeWindowStatus.eveningStart)}–
                {formatHm12h(barcodeWindowStatus.eveningEnd)} IST
              </span>
            </div>
          </div>
          <Link
            href="/admin/dashboard"
            className="text-xs font-bold underline shrink-0 self-start sm:self-auto"
          >
            Adjust Time Schedule
          </Link>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Mode Tabs (Camera Scan vs Upload Image) + Manual Fallback */}
        <div className="lg:col-span-6 space-y-4">
          {/* BarcodesTalk-style Method Switcher */}
          <div className="bg-white rounded-2xl border border-slate-200 p-1.5 grid grid-cols-2 gap-1.5 shadow-xs">
            <button
              type="button"
              onClick={() => setScanTab("CAMERA")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                scanTab === "CAMERA"
                  ? "bg-[#13294b] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>Live Camera</span>
            </button>
            <button
              type="button"
              onClick={() => {
                releaseCamera();
                setScanTab("UPLOAD");
              }}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-2 text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                scanTab === "UPLOAD"
                  ? "bg-[#13294b] text-white shadow-xs"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span>Upload Image</span>
            </button>
          </div>

          {scanTab === "CAMERA" ? (
            <div className="bg-slate-950 rounded-2xl border border-slate-800 overflow-hidden shadow-lg">
              {/* Camera Viewport */}
              <div
                onClick={() => {
                  if (scanning && focusSupported) void triggerManualFocus();
                }}
                className="relative aspect-[4/3] w-full bg-slate-900 flex items-center justify-center overflow-hidden"
              >
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  autoPlay
                  className={`w-full h-full object-cover ${scanning ? "block" : "hidden"}`}
                />

                {!scanning && (
                  <div className="text-center px-6 space-y-3">
                    <div className="w-16 h-16 rounded-2xl bg-teal-500/15 border border-teal-400/30 flex items-center justify-center mx-auto">
                      <Camera className="w-8 h-8 text-teal-300" />
                    </div>
                    <p className="text-white font-display font-semibold text-base">
                      Browser Camera Ready
                    </p>
                    <p className="text-slate-400 text-xs max-w-xs mx-auto">
                      Decoding runs 100% locally in your browser. Click &ldquo;Start
                      Scanning&rdquo; or switch to &ldquo;Upload Barcode Image&rdquo; to
                      scan a PNG/JPG/screenshot.
                    </p>
                  </div>
                )}

                {scanning && (
                  <>
                    <div className="absolute top-3 left-3 rounded-full bg-slate-950/75 border border-white/15 px-2.5 py-1 text-[10px] font-mono font-semibold text-teal-300 pointer-events-none">
                      {scanEngineMode === "NATIVE" ? "FAST NATIVE SCAN" : "HIGH-SPEED ROI SCAN"}
                      {focusSupported ? " • TAP TO FOCUS" : ""}
                    </div>
                    <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                      <div className="w-[82%] max-w-[340px] h-36 rounded-xl border-2 border-teal-400/90 shadow-[0_0_0_9999px_rgba(2,6,23,0.38)] relative">
                        <div className="absolute inset-x-3 top-1/2 h-0.5 bg-teal-400/80 animate-pulse" />
                        <span className="absolute -bottom-6 left-1/2 -translate-x-1/2 text-[11px] font-mono font-semibold text-teal-300 whitespace-nowrap bg-slate-950/75 px-2.5 py-0.5 rounded-full">
                          {pendingApproval ? "AWAITING APPROVAL" : "ALIGN CODE 128 BARCODE"}
                        </span>
                      </div>
                    </div>
                  </>
                )}

                {submittingScan && (
                  <div className="absolute top-3 right-3 rounded-full bg-slate-950/80 border border-teal-400/40 px-3 py-1 text-xs text-teal-300 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Verifying...
                  </div>
                )}
              </div>

              {/* Camera Controls Bar */}
              <div className="p-4 bg-slate-900 border-t border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {!scanning ? (
                      <button
                        type="button"
                        disabled={starting}
                        onClick={() => void startScanner(selectedDeviceId || undefined)}
                        className="inline-flex items-center gap-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm px-4 py-2.5 cursor-pointer"
                      >
                        {starting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Camera className="w-4 h-4" />
                        )}
                        {starting ? "Starting Camera..." : "Start Scanning"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={releaseCamera}
                        className="inline-flex items-center gap-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-bold text-sm px-4 py-2.5 cursor-pointer"
                      >
                        <CameraOff className="w-4 h-4" />
                        Stop Scanning
                      </button>
                    )}

                    {devices.length > 1 && (
                      <button
                        type="button"
                        onClick={() => void flipCamera()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-semibold px-3 py-2.5 cursor-pointer"
                      >
                        <SwitchCamera className="w-4 h-4" />
                        Flip Camera
                      </button>
                    )}

                    {torchSupported && scanning && (
                      <button
                        type="button"
                        onClick={() => void toggleTorch()}
                        className={`inline-flex items-center gap-1.5 rounded-xl text-xs font-semibold px-3 py-2.5 cursor-pointer ${
                          torchOn
                            ? "bg-amber-400 text-slate-950"
                            : "bg-white/10 hover:bg-white/15 text-white"
                        }`}
                      >
                        <Flashlight className="w-4 h-4" />
                        {torchOn ? "Flash On" : "Flash"}
                      </button>
                    )}
                  </div>

                  {devices.length > 0 && (
                    <select
                      value={selectedDeviceId}
                      onChange={(e) => void handleDeviceChange(e.target.value)}
                      className="rounded-lg bg-slate-800 border border-slate-700 text-slate-200 text-xs px-2.5 py-2 max-w-[200px]"
                    >
                      {devices.map((d, i) => (
                        <option key={d.deviceId} value={d.deviceId}>
                          {d.label || `Camera ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {zoomRange && scanning && (
                  <div className="flex items-center gap-3 text-xs text-slate-300">
                    <ZoomIn className="w-4 h-4 text-teal-300 shrink-0" />
                    <input
                      type="range"
                      min={zoomRange.min}
                      max={zoomRange.max}
                      step={zoomRange.step}
                      value={zoomValue}
                      onChange={(e) => void handleZoomChange(Number(e.target.value))}
                      className="flex-1 accent-teal-400"
                      aria-label="Camera zoom"
                    />
                    <span className="font-mono w-10 text-right">{zoomValue.toFixed(1)}x</span>
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Upload / Drag-Drop / Paste Barcode Image Panel */
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(true);
                }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOver(false);
                  const file = e.dataTransfer.files?.[0];
                  if (file) void handleImageFile(file);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 text-center transition-colors cursor-pointer space-y-3 ${
                  dragOver
                    ? "border-teal-500 bg-teal-50/70"
                    : "border-slate-300 hover:border-teal-500 hover:bg-slate-50"
                }`}
              >
                <div className="w-14 h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center mx-auto">
                  {decodingImage ? (
                    <Loader2 className="w-7 h-7 text-teal-700 animate-spin" />
                  ) : (
                    <ImageIcon className="w-7 h-7 text-teal-700" />
                  )}
                </div>
                <div>
                  <p className="font-display font-bold text-base text-slate-900">
                    {decodingImage
                      ? "Decoding Barcode Image..."
                      : "Drop Barcode Image Here or Click to Upload"}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Supports PNG, JPG, WebP, SVG, or paste screenshot directly with{" "}
                    <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[10px]">
                      Ctrl+V
                    </kbd>
                    . Processed 100% locally in your browser.
                  </p>
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleImageFile(file);
                    e.target.value = "";
                  }}
                  className="sr-only"
                />
              </div>

              {uploadedPreviewUrl && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center gap-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={uploadedPreviewUrl}
                    alt="Uploaded barcode preview"
                    className="h-14 w-auto rounded border border-slate-200 bg-white p-1 object-contain"
                  />
                  <div className="text-xs text-slate-600">
                    <p className="font-semibold text-slate-900">Uploaded Barcode Image</p>
                    <p>Decoded locally in browser</p>
                  </div>
                </div>
              )}

              {uploadedDecodeError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-800 flex items-start gap-2">
                  <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{uploadedDecodeError}</span>
                </div>
              )}
            </div>
          )}

          {cameraError && scanTab === "CAMERA" && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800 flex items-start gap-2.5">
              <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Camera Notice</p>
                <p className="mt-0.5">{cameraError}</p>
              </div>
            </div>
          )}

          {/* Decoded Barcode Chip (BarcodesTalk-style Copyable Result) */}
          {lastDecodedToken && (
            <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex items-center justify-between gap-3 shadow-xs">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Last Decoded Output ({lastDecodedToken.format})
                </p>
                <p className="font-mono font-bold text-sm text-slate-900 truncate">
                  {lastDecodedToken.value}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void copyDecodedToken()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer shrink-0"
              >
                <Copy className="w-3.5 h-3.5 text-teal-700" />
                {copiedToken ? "Copied" : "Copy"}
              </button>
            </div>
          )}

          {/* Manual Fallback Entry */}
          <form
            onSubmit={handleManualSubmit}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-teal-700" />
                <h2 className="font-display font-bold text-sm text-slate-900">
                  Manual Verification Fallback
                </h2>
              </div>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setManualMode("STUDENT_ID")}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    manualMode === "STUDENT_ID"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  Student ID / Roll
                </button>
                <button
                  type="button"
                  onClick={() => setManualMode("BARCODE")}
                  className={`px-2.5 py-1 rounded-md cursor-pointer ${
                    manualMode === "BARCODE"
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  Barcode Token
                </button>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={
                  manualMode === "STUDENT_ID"
                    ? "Enter Student ID or Roll No (e.g. 24AJ1A4231)"
                    : "Enter Barcode Value (e.g. SCB-8ACEC1EE1B1D)"
                }
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
              <button
                type="submit"
                disabled={submittingScan || !manualInput.trim()}
                className="rounded-xl bg-[#13294b] hover:bg-[#1e3a5f] disabled:opacity-50 text-white font-semibold text-sm px-5 py-2.5 cursor-pointer shrink-0"
              >
                Verify
              </button>
            </div>
          </form>
        </div>

        {/* Right: Student Verification Result & Live Scan Feed */}
        <div className="lg:col-span-6 space-y-5">
          {lastResult ? (
            <div
              className={`rounded-2xl border-2 p-6 shadow-sm space-y-5 ${
                lastResult.code === "SUCCESS"
                  ? "bg-emerald-50 border-emerald-400"
                  : lastResult.code === "DUPLICATE"
                    ? "bg-amber-50 border-amber-400"
                    : "bg-rose-50 border-rose-300"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  {lastResult.code === "SUCCESS" ? (
                    <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0" />
                  ) : lastResult.code === "DUPLICATE" ? (
                    <AlertTriangle className="w-8 h-8 text-amber-600 shrink-0" />
                  ) : (
                    <XCircle className="w-8 h-8 text-rose-600 shrink-0" />
                  )}
                  <div>
                    <p
                      className={`font-display font-extrabold text-lg ${
                        lastResult.code === "SUCCESS"
                          ? "text-emerald-900"
                          : lastResult.code === "DUPLICATE"
                            ? "text-amber-900"
                            : "text-rose-900"
                      }`}
                    >
                      {lastResult.message}
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5" />
                      {lastResult.server_date || todayIST}{" "}
                      {lastResult.server_time ? `• ${lastResult.server_time} IST` : ""}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-white/90 border border-slate-300 px-2.5 py-0.5 font-mono text-xs font-bold text-slate-800">
                  {lastResult.code}
                </span>
              </div>

              {lastResult.student && (
                <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4">
                  <div className="w-20 h-24 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center shrink-0">
                    {lastResult.student.photo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={lastResult.student.photo_url}
                        alt={lastResult.student.full_name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-8 h-8 text-slate-400" />
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-xs flex-1 min-w-0">
                    <div className="col-span-2">
                      <p className="font-display font-bold text-base text-slate-900">
                        {lastResult.student.full_name}
                      </p>
                    </div>
                    <div>
                      <span className="text-slate-500">Student ID:</span>{" "}
                      <span className="font-mono font-semibold text-slate-900">
                        {lastResult.student.student_id}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Roll No:</span>{" "}
                      <span className="font-mono font-semibold text-slate-900">
                        {lastResult.student.roll_number}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Department:</span>{" "}
                      <span className="font-semibold text-slate-900">
                        {lastResult.student.department_code}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">Year / Sec:</span>{" "}
                      <span className="font-semibold text-slate-900">
                        Yr {lastResult.student.year} • {lastResult.student.section}
                      </span>
                    </div>
                    {lastResult.attendance && (
                      <div className="col-span-2 pt-1.5 mt-1 border-t border-slate-100 flex flex-wrap gap-3 text-slate-700">
                        <span>
                          <strong>Status:</strong>{" "}
                          <span className="text-emerald-700 font-bold">
                            {lastResult.attendance.status}
                          </span>
                        </span>
                        <span>
                          <strong>Date:</strong> {lastResult.attendance.attendance_date}
                        </span>
                        <span>
                          <strong>Time:</strong>{" "}
                          {formatISTDateTime(lastResult.attendance.marked_at)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2 shadow-xs">
              <ShieldCheck className="w-10 h-10 text-teal-600 mx-auto" />
              <h2 className="font-display font-bold text-base text-slate-900">
                Awaiting Barcode Scan
              </h2>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Scan via live camera, drop/paste a barcode image, or enter a Student ID. A
                verification popup lets you click <strong>Approve</strong> or{" "}
                <strong>Cancel</strong> before saving attendance.
              </p>
            </div>
          )}

          {/* Session Scan Feed with Clear History */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-sm text-slate-900">
                Scanner Session History ({recentHistory.length})
              </h3>
              {recentHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setRecentHistory([])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear History
                </button>
              )}
            </div>

            {recentHistory.length === 0 ? (
              <p className="text-xs text-slate-500">
                No scans processed in this browser session yet.
              </p>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                {recentHistory.map((item, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl border border-slate-100 bg-slate-50 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {item.student?.full_name || item.message}
                      </p>
                      <p className="text-slate-500 font-mono">
                        {item.student?.student_id || "—"} • {item.server_time || ""}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 font-bold ${
                        item.code === "SUCCESS"
                          ? "bg-emerald-100 text-emerald-800"
                          : item.code === "DUPLICATE"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-800"
                      }`}
                    >
                      {item.code}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =================================================================== */}
      {/* APPROVE / CANCEL CONFIRMATION POPUP MODAL                           */}
      {/* =================================================================== */}
      {pendingApproval && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="approve-modal-title"
        >
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full max-h-[92dvh] overflow-y-auto shadow-2xl">
            <div className="bg-[#0b192c] px-6 py-4 text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-teal-300" />
                <div>
                  <h2 id="approve-modal-title" className="font-display font-bold text-base">
                    Verify Student &amp; Approve Attendance
                  </h2>
                  <p className="text-[11px] text-slate-300">
                    {pendingApproval.session_name} • {pendingApproval.server_date}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCancelApproval}
                disabled={approving}
                aria-label="Close verification popup"
                className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="flex items-start gap-4">
                <div className="w-24 h-28 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden flex items-center justify-center shrink-0">
                  {pendingApproval.student.photo_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={pendingApproval.student.photo_url}
                      alt={pendingApproval.student.full_name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <User className="w-10 h-10 text-slate-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1 text-xs">
                  <span className="inline-block rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5 text-[10px] font-bold">
                    {pendingApproval.student.status}
                  </span>
                  <h3 className="font-display font-extrabold text-lg text-slate-900 leading-tight">
                    {pendingApproval.student.full_name}
                  </h3>
                  <p className="font-mono text-slate-700">
                    ID: <strong>{pendingApproval.student.student_id}</strong>
                  </p>
                  <p className="font-mono text-slate-700">
                    Roll: <strong>{pendingApproval.student.roll_number}</strong>
                  </p>
                  <p className="text-slate-600">
                    {pendingApproval.student.department_code} —{" "}
                    {pendingApproval.student.department_name}
                  </p>
                  <p className="text-slate-600">
                    Year {pendingApproval.student.year} • Sem{" "}
                    {pendingApproval.student.semester} • Sec{" "}
                    {pendingApproval.student.section}
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700 flex items-center justify-between">
                <span>
                  Barcode ({pendingApproval.barcode_format}):{" "}
                  <strong className="font-mono">{pendingApproval.barcode_value}</strong>
                </span>
                <span className="font-mono text-slate-500">
                  {pendingApproval.server_time} IST
                </span>
              </div>

              {buses.length > 0 && (
                <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3 space-y-1.5">
                  <label
                    htmlFor="modal-bus-select"
                    className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-teal-900"
                  >
                    <Bus className="w-3.5 h-3.5 text-teal-700" />
                    Count Student On Bus
                  </label>
                  <select
                    id="modal-bus-select"
                    value={selectedBusId}
                    disabled={approving}
                    onChange={(e) => handleBusSelect(e.target.value)}
                    className="w-full rounded-lg border border-teal-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  >
                    <option value="">Campus Gate Only (No Bus Count)</option>
                    {buses.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bus_number} — {b.route_name} ({b.boarded_count ?? 0}/
                        {b.capacity ?? 50})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleCancelApproval}
                  disabled={approving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold py-3 text-sm cursor-pointer"
                >
                  <X className="w-4 h-4 text-rose-600" />
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={() => void handleApproveAttendance()}
                  disabled={approving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold py-3 text-sm shadow-sm cursor-pointer"
                >
                  {approving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Check className="w-4 h-4" />
                  )}
                  {approving ? "Saving..." : "Approve"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
