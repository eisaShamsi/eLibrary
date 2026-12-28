const encoder = new TextEncoder();
const magic = encoder.encode("RIWAQ01");
export const requireValid = (value) => {
  if (!value) throw Error("Invalid RIWAQ archive");
};
// Binary v1: signature, salt (16 bytes), nonce (12), authenticated JSON including GCM tag.
async function archiveKey(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    key,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: magic },
    await archiveKey(password, salt),
    encoder.encode(JSON.stringify(data)),
  );
  return new Blob([magic, salt, iv, encrypted], {
    type: "application/octet-stream",
  });
}
export async function unseal(file, password) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  requireValid(bytes.length > 51 && magic.every((v, i) => bytes[i] === v));
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.subarray(23, 35), additionalData: magic },
    await archiveKey(password, bytes.subarray(7, 23)),
    bytes.subarray(35),
  );
  return JSON.parse(new TextDecoder().decode(raw));
}
