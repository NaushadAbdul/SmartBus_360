import { NextResponse } from "next/server";
import crypto from "node:crypto";
import sharp from "sharp";
import { requireApiRole } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { tracedApiHandler } from "@/lib/observability/telemetry";
import { supabaseBreaker } from "@/lib/resilience/circuit-breaker";

const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB raw input

export async function POST(request: Request) {
  return tracedApiHandler("api.upload.photo", request, async () => {
    const auth = await requireApiRole(["ADMIN"]);
    if ("errorResponse" in auth) return auth.errorResponse;

    const formData = await request.formData().catch(() => null);
    if (!formData) {
      return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Image file is required" }, { status: 400 });
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        { error: "Only JPG, PNG, and WebP images are supported." },
        { status: 400 }
      );
    }

    if (file.size > MAX_SIZE_BYTES) {
      return NextResponse.json(
        { error: "Photo size must be 5 MB or smaller." },
        { status: 400 }
      );
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    // Convert & downscale to compressed WebP for fast page loads and minimal storage footprint
    const webpBuffer = await sharp(rawBuffer)
      .rotate()
      .resize(640, 768, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();

    const folder = String(formData.get("folder") || "students").replace(
      /[^a-z0-9_-]/gi,
      ""
    );
    const filePath = `${folder}/${Date.now()}-${crypto.randomBytes(6).toString("hex")}.webp`;

    const admin = createSupabaseAdminClient();
    const { error: uploadError } = await supabaseBreaker.execute(async () => {
      return await admin.storage.from("student-photos").upload(filePath, webpBuffer, {
        contentType: "image/webp",
        cacheControl: "31536000",
        upsert: false,
      });
    }, 8000);

    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 500 });
    }

    const { data: urlData } = admin.storage
      .from("student-photos")
      .getPublicUrl(filePath);

    return NextResponse.json({
      url: urlData.publicUrl,
      path: filePath,
      format: "webp",
      bytes: webpBuffer.length,
    });
  });
}
