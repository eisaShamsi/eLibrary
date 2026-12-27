import { reportWord } from "./formats.js";

export function exportBrief(lines, ext) {
  if (ext === "pdf") {
    // Print only the requested report, without the surrounding library.
    const frame = document.createElement("iframe");
    frame.style.cssText =
      "position:fixed;width:1px;height:1px;bottom:0;border:0";
    document.body.append(frame);
    const doc = frame.contentDocument;
    doc.documentElement.lang = document.documentElement.lang;
    doc.documentElement.dir = document.documentElement.dir;
    doc.title = "Riwaq";
    const style = doc.createElement("style");
    style.textContent =
      "@page{size:A4;margin:2cm}body{font:13pt/1.7 sans-serif;overflow-wrap:anywhere}h1{color:#10584f}p{white-space:pre-wrap;break-inside:avoid}";
    doc.head.append(style);
    lines.forEach((text, i) => {
      const p = doc.createElement(i ? "p" : "h1");
      p.dir = "auto";
      p.textContent = text;
      doc.body.append(p);
    });
    frame.contentWindow.onafterprint = () => frame.remove();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 120000);
    return;
  }
  const md = ext === "md";
  const data =
    ext === "docx"
      ? reportWord(lines)
      : md
        ? lines
            .map(
              (s, i) =>
                (i ? "" : "# ") +
                s
                  .replace(/[\\`*_{}[\]()<>#+.!|~-]/g, "\\$&")
                  .replaceAll("\n", "  \n"),
            )
            .join("\n\n")
        : lines.join("\n\n");
  const type =
    ext === "docx"
      ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : md
        ? "text/markdown;charset=utf-8"
        : "text/plain;charset=utf-8";
  const a = document.createElement("a");
  a.download = "Riwaq-report." + ext;
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
