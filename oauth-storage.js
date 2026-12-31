import Dexie from "dexie";

// Only the sealed envelope lives in the tab. The separate key store is never
// part of a library snapshot. This does not defend against same-origin script.
const db = new Dexie("eLibrary-oauth-keys");
db.version(1).stores({ keys: "id,expires" });
const encoder = new TextEncoder();
const encode = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const decode = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
const algorithm = (slot, iv) => ({
  name: "AES-GCM",
  iv,
  additionalData: encoder.encode(slot),
});

function envelope(slot) {
  const raw = sessionStorage.getItem(slot);
  if (!raw) return null;
  try {
    const value = JSON.parse(raw);
    if (value.v === 1 && typeof value.id === "string") return value;
  } catch {
    // Discard corrupt and pre-encryption sessions. Never restore plaintext.
  }
  sessionStorage.removeItem(slot);
  throw Error("auth");
}

export function clearSlot(slot) {
  let record;
  try {
    record = envelope(slot);
  } catch {
    return;
  }
  sessionStorage.removeItem(slot);
  if (record) void db.keys.delete(record.id).catch(() => {});
}

// Tabs can close without an unload event. Reclaim abandoned keys on next use.
export function pruneKeys() {
  void db.keys
    .where("expires")
    .belowOrEqual(Date.now())
    .delete()
    .catch(() => {});
}

export async function seal(slot, value, expires) {
  if (!Number.isFinite(expires) || expires <= Date.now()) throw Error("auth");
  const id = crypto.randomUUID();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const data = await crypto.subtle.encrypt(
    algorithm(slot, iv),
    key,
    encoder.encode(JSON.stringify(value)),
  );
  const sealed = JSON.stringify({
    v: 1,
    id,
    iv: encode(iv),
    data: encode(data),
  });
  await db.keys.add({ id, key, expires });
  try {
    clearSlot(slot);
    sessionStorage.setItem(slot, sealed);
  } catch (error) {
    await db.keys.delete(id);
    throw error;
  }
}

export async function unseal(slot, consume = false) {
  const record = envelope(slot);
  if (!record) return null;
  if (consume) sessionStorage.removeItem(slot);
  try {
    const entry = await db.transaction("rw", db.keys, async () => {
      const item = await db.keys.get(record.id);
      // Consume PKCE keys atomically, even if another tab copied the envelope.
      if (consume) await db.keys.delete(record.id);
      return item;
    });
    if (!entry || entry.expires <= Date.now()) throw Error("auth");
    const data = await crypto.subtle.decrypt(
      algorithm(slot, decode(record.iv)),
      entry.key,
      decode(record.data),
    );
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    if (!consume) clearSlot(slot);
    throw Error("auth");
  }
}
