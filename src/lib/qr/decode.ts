/**
 * QR payload helpers used by the verifier. Image decoding (camera, upload)
 * was removed with the web UI: callers send the QR text in `qrData`.
 */

/**
 * A BOA receipt QR: base64 of AES-CBC ciphertext (a multiple of 16 bytes).
 * It is only an input: BOA must still confirm the reference inside it.
 */
export function isBoaQrPayload(input: string): boolean {
  const t = input.trim();
  if (t.length < 80 || t.length > 4096) return false;
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(t)) return false;
  try {
    const decoded = atob(t);
    return decoded.length % 16 === 0 && decoded.length >= 32;
  } catch {
    return false;
  }
}
