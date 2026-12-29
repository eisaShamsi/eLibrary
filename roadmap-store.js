import Dexie from "dexie";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
const storage = new Dexie("riwaq-roadmaps");
storage.version(1).stores({ plans: "id, library" });
storage.version(2).stores({ seen: "hash" });
const { plans, seen } = storage;
export const list = (library) => plans.where({ library }).toArray();
export const notify = () => window.dispatchEvent(new Event("roadmaps-edited"));
export async function addPlan(plan) {
  await plans.add(plan);
  notify();
}
function check(ok) {
  if (!ok) throw Error("Invalid reading roadmap");
}
function string(value, limit = 100000) {
  check(typeof value === "string" && value.length <= limit);
  return value;
}
export function validatePlans(data) {
  check(Array.isArray(data) && data.length <= 10000);
  return data.map(
    ({ library, name, topic, kind, items, suggestions, folder }) => {
      check(
        library === 1 ||
          /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(
            string(library, 36),
          ),
      );
      check(
        Number.isInteger(kind) &&
          kind >= 0 &&
          kind <= 3 &&
          string(name).trim() &&
          Array.isArray(items) &&
          items.length <= 50000,
      );
      if (suggestions !== undefined)
        check(Array.isArray(suggestions) && suggestions.length <= 5);
      const refs = new Set();
      return {
        library,
        name,
        ...(folder === true ? { folder: true } : {}),
        ...(suggestions
          ? { suggestions: suggestions.map((v) => string(v, 500)) }
          : {}),
        topic: string(topic),
        kind,
        items: items.map(({ ref, done, section, locator, note, route }) => {
          check(
            string(ref, 512).trim() &&
              !refs.has(ref) &&
              typeof done === "boolean",
          );
          if (route !== undefined)
            check(
              route === "+" ||
                (string(route, 121).startsWith("/") && route.slice(1).trim()),
            );
          refs.add(ref);
          return {
            ref,
            done,
            section: string(section),
            locator: string(locator),
            note: string(note, 1000000),
            ...(route === undefined ? {} : { route: string(route, 121) }),
          };
        }),
      };
    },
  );
}
const signature = (p) =>
  bytesToHex(
    sha256(new TextEncoder().encode(JSON.stringify(validatePlans([p])[0]))),
  );
export const planSnapshot = async () => validatePlans(await plans.toArray());
export async function update(plan, change) {
  const result = await storage.transaction("rw", plans, seen, async () => {
    const latest = await plans.get(plan.id);
    if (latest?.version !== plan.version || latest.library !== plan.library)
      throw Error("Stale roadmap");
    await seen.put({ hash: signature(latest) });
    if (!change) return plans.delete(plan.id);
    change(latest);
    latest.version++;
    await plans.put(latest);
    return latest;
  });
  notify();
  return result;
}
// Import distinct snapshots as independent plans. Never overwrite a local revision.
export async function mergePlans(input, alive, restore = false) {
  const rows = validatePlans(input);
  return storage.transaction("rw", plans, seen, async () => {
    const known = new Set((await plans.toArray()).map(signature));
    if (!restore)
      for (const key of await seen.toCollection().primaryKeys()) known.add(key);
    const additions = [];
    for (const row of rows) {
      const hash = signature(row);
      if (known.has(hash)) continue;
      known.add(hash);
      additions.push({ ...row, id: crypto.randomUUID(), version: 1 });
    }
    if (!alive()) return 0;
    await plans.bulkAdd(additions);
    if (!alive()) throw Error("Cancelled");
    return additions.length;
  });
}
