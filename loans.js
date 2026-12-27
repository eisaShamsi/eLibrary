import { dateText } from "./regional.js";
// A return date is a calendar day in the reader's local time zone.
export function validDue(value) {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d\d-\d\d$/.test(value))
    return false;
  const day = Date.parse(value);
  return (
    Number.isFinite(day) && new Date(day).toISOString().slice(0, 10) === value
  );
}

export function dueState(book, now = new Date()) {
  const due = book.transfer?.due;
  if (!validDue(due)) return "undated";
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const days = (Date.parse(due) - today) / 86400000;
  return days < 0
    ? "late"
    : days === 0
      ? "today"
      : days <= 7
        ? "soon"
        : "later";
}

export const dueLabels = {
  late: "متأخرة|Overdue",
  today: "اليوم|Today",
  soon: "خلال أسبوع|Next 7 days",
  later: "لاحقًا|Later",
  undated: "بلا موعد|No date",
};

export function dueText(book, t) {
  const state = dueState(book);
  return (
    t(dueLabels[state]) +
    (state === "undated"
      ? ""
      : " · " + "\u2066" + dateText(book.transfer.due) + "\u2069")
  );
}

const escapeText = (s) =>
  String(s)
    .replace(/[\\,;]/g, "\\$&")
    .replace(/\r\n?|\n/g, "\\n");
// Fold UTF-8 lines at 75 octets without splitting Arabic characters.
function fold(line) {
  const encoder = new TextEncoder();
  let out = "",
    size = 0;
  for (const ch of line) {
    const bytes = encoder.encode(ch).length;
    if (size + bytes > 75) {
      out += "\r\n ";
      size = 1;
    }
    out += ch;
    size += bytes;
  }
  return out;
}

export function calendar(books, t, home) {
  const stamp =
    new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//RIWAQ//Loans//EN",
  ];
  for (const book of books) {
    const move = book.transfer;
    if (move?.mode !== "loan" || !validDue(move.due)) continue;
    const summary = t("إرجاع كتاب|Return book") + " · " + book.title;
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + escapeText(book.syncId || book.id) + "@riwaq",
      "DTSTAMP:" + stamp,
      "DTSTART;VALUE=DATE:" + move.due.replaceAll("-", ""),
      "SUMMARY:" + escapeText(summary),
      "LOCATION:" +
        escapeText([home(move.home), move.shelf].filter(Boolean).join(" · ")),
      "TRANSP:TRANSPARENT",
      "BEGIN:VALARM",
      "TRIGGER:-PT15H",
      "ACTION:DISPLAY",
      "DESCRIPTION:" + escapeText(summary),
      "END:VALARM",
      "END:VEVENT",
    );
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
