// Only interface strings belong here. Never normalize stored book data.
export { westernDigits as interfaceDigits } from "./script-search.js";
export function validTranslation(value) {
  return (
    typeof value === "string" &&
    !!value.trim() &&
    !/[<>"|\u202a-\u202e\u2066-\u2069]/u.test(value)
  );
}
export function validPack(pack) {
  return (
    pack &&
    validTranslation(pack.name) &&
    ["ltr", "rtl"].includes(pack.direction) &&
    ["preview", "reviewed"].includes(pack.stage) &&
    pack.messages &&
    typeof pack.messages === "object" &&
    !Array.isArray(pack.messages) &&
    Object.values(pack.messages).every(validTranslation)
  );
}
