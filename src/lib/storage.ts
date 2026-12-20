import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Verschlüsselung für sensible Dateien (Ausweis, Unterschrift), AES-256-GCM.
 * Format: 12 Byte IV | 16 Byte Auth-Tag | Daten.
 */
function key() {
  const raw = process.env.UPLOAD_ENCRYPTION_KEY;
  if (!raw) throw new Error("UPLOAD_ENCRYPTION_KEY fehlt");
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) throw new Error("UPLOAD_ENCRYPTION_KEY muss 32 Bytes (base64) lang sein");
  return buf;
}

export function encrypt(data: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

export function decrypt(blob: Buffer): Buffer {
  const decipher = createDecipheriv("aes-256-gcm", key(), blob.subarray(0, 12));
  decipher.setAuthTag(blob.subarray(12, 28));
  return Buffer.concat([decipher.update(blob.subarray(28)), decipher.final()]);
}
