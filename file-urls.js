// Keep file contents and untrusted MIME metadata out of navigation targets.
// Only expose a browser-generated, same-origin handle with a known media type.
function localURL(data, type) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const parsed = new URL(url);
  if (parsed.protocol !== "blob:" || parsed.origin !== location.origin) {
    URL.revokeObjectURL(url);
    throw Error("Invalid local file URL");
  }
  return parsed.href;
}

const audioTypes = new Map([
  ["MP3", "audio/mpeg"],
  ["M4B", "audio/mp4"],
  ["M4A", "audio/mp4"],
  ["WAV", "audio/wav"],
  ["OGG", "audio/ogg"],
]);

export function audioURL(file, format) {
  const type = audioTypes.get(format);
  if (!type || !(file instanceof Blob) || !file.size)
    throw Error("Invalid audio");
  return localURL(file, type);
}

export function pdfURL(file) {
  if (!(file instanceof Blob) || !file.size) throw Error("Invalid PDF");
  return localURL(file, "application/pdf");
}

export function exportURL(data, ext) {
  if (typeof data === "string") {
    if (["txt", "ris", "bib"].includes(ext))
      return localURL(data, "text/plain;charset=utf-8");
    if (ext === "json") return localURL(data, "application/json;charset=utf-8");
  }
  const docx =
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (ext === "docx" && data instanceof Blob && data.type === docx && data.size)
    return localURL(data, docx);
  throw Error("Invalid export");
}
