import "server-only";
import crypto from "node:crypto";

/**
 * Generates an opaque, non-guessable Code 128 barcode payload.
 * Encodes NO personal student information.
 * Format: SCB-<12 hex chars> (48 bits of cryptographic entropy).
 */
export function generateOpaqueBarcodeValue(): string {
  const token = crypto.randomBytes(6).toString("hex").toUpperCase();
  return `SCB-${token}`;
}
