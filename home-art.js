// Decorative inline drawings have no external asset or tracking dependencies.
const openBook =
  '<path fill="#ffce76" d="M19 84l82 5 80-5v17l-80 10-82-10z"/><path fill="#fff5da" d="M27 59q39-9 73 11 33-20 73-11v35q-43-5-73 10-30-15-73-10z"/><path fill="none" stroke="#b4814d" stroke-width="2" d="M100 70v34M41 70q24-3 45 5m-45 4q24-3 45 6m27-10q20-8 45-5m-45 15q20-9 45-6"/>';
const art = {
  student:
    openBook +
    '<path fill="#67cbb7" d="M69 29h65v21q-33 23-65 0z"/><path fill="#e3d5ff" d="M42 25l58-20 59 20-59 19z"/><path fill="none" stroke="#ffcb69" stroke-width="3" d="M101 24l47 5v24"/><path fill="#ffcb69" d="M148 46l-5 12h10z"/>',
  research:
    openBook +
    '<g transform="rotate(-35 105 47)"><rect x="97" y="58" width="13" height="45" rx="6" fill="#d28454"/><circle cx="103" cy="34" r="29" fill="#194851" stroke="#fcc767" stroke-width="6"/><path d="M87 36l14-12 16 22" stroke="#b3eadf" fill="none" stroke-width="2"/><g fill="#fff3d4"><circle cx="87" cy="36" r="4"/><circle cx="101" cy="24" r="4"/><circle cx="117" cy="46" r="4"/></g></g>',
  simple:
    openBook +
    '<path d="M102 53C56 26 88 3 102 22c16-19 43 7 0 31" fill="#ffaa80"/>',
  senior:
    openBook +
    '<g fill="#314f56" stroke="#ffcc70" stroke-width="5"><circle cx="76" cy="45" r="20"/><circle cx="124" cy="45" r="20"/><path d="M95 43h10m-49-3H43m101 0h13"/></g>',
  curator:
    '<rect x="21" y="13" width="158" height="96" rx="5" fill="#352d2a" stroke="#e1aa6c" stroke-width="5"/><path d="M20 61h160" stroke="#e1aa6c" stroke-width="5"/>' +
    Array.from({ length: 18 }, (_, i) => {
      const x = 30 + (i % 9) * 16,
        y = i < 9 ? 58 : 106,
        h = 29 + ((i * 7) % 12);
      return (
        '<rect x="' +
        x +
        '" y="' +
        (y - h) +
        '" width="13" height="' +
        h +
        '" rx="2" fill="' +
        ["#daad63", "#669e92", "#ec865d", "#eee2c3"][i % 4] +
        '"/><path stroke="#fff9dc" stroke-width="2" d="M' +
        (x + 2) +
        " " +
        (y - 7) +
        'h9"/>'
      );
    }).join(""),
};
export function illustration(mode) {
  return art[mode]
    ? '<svg class="roleArt" aria-hidden="true" viewBox="0 0 200 120"><ellipse cx="100" cy="110" rx="88" ry="5" fill="#0002"/><circle cx="100" cy="57" r="55" fill="#ffffff0d"/><path fill="#ffde91" d="M29 24l3 7 7 3-7 3-3 7-3-7-7-3 7-3zM170 6l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/>' +
        art[mode] +
        "</svg>"
    : "";
}
