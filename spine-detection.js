// A single shelf, photographed almost head-on. Look for persistent vertical
// colour transitions, not the shorter strokes belonging to letters.
export function detectSpines({ width: w, height: h, data }) {
  if (h < 100 || w < 70) return [];
  const rows = 64,
    radius = Math.max(2, Math.round(h / 200));
  const gradients = new Uint8Array(w * rows);
  for (let j = 0; j < rows; j++) {
    const y = Math.floor(h * (0.1 + (0.8 * j) / rows));
    for (let x = radius; x < w - radius; x++) {
      const i = 4 * (y * w + x - radius),
        k = i + 8 * radius;
      const contrast = Math.max(
        Math.abs(data[i] - data[k]),
        Math.abs(data[i + 1] - data[k + 1]),
        Math.abs(data[i + 2] - data[k + 2]),
      );
      gradients[j * w + x] = contrast >= 24 ? Math.min(90, contrast) : 0;
    }
  }
  const minWidth = Math.max(9, Math.round(h * 0.028), Math.round(w / 45));
  const candidates = [];
  for (let delta = -22; delta <= 22; delta++) {
    const lean = delta * radius;
    const shifts = Array.from({ length: rows }, (_, i) =>
      Math.round(lean * ((0.8 * i) / rows - 0.4)),
    );
    for (let x = minWidth; x < w - minWidth; x++) {
      let strength = 0,
        count = 0;
      for (let j = 0; j < rows; j++) {
        const col = x + shifts[j];
        if (col < 0 || col >= w) continue;
        const v = gradients[j * w + col];
        if (v) {
          strength += v;
          count++;
        }
      }
      if (count >= rows * 0.78)
        candidates.push({
          x,
          lean,
          score: strength + count * 60 - Math.abs(lean),
        });
    }
  }
  const seams = [];
  for (const c of candidates.sort((a, b) => b.score - a.score)) {
    if (
      seams.every(
        (s) => Math.abs(s.x - c.x) >= minWidth + Math.abs(s.lean - c.lean) / 2,
      )
    )
      seams.push(c);
  }
  seams.sort((a, b) => a.x - b.x);
  const edges = [{ x: 0, lean: 0 }, ...seams, { x: w, lean: 0 }];
  const regions = [];
  for (let i = 1; i < edges.length; i++) {
    const left = edges[i - 1],
      right = edges[i],
      width = right.x - left.x;
    if (width > h * 0.52 || width < minWidth) continue;
    const at = (edge, dy) =>
      Math.min(w, Math.max(0, Math.round(edge.x + dy * edge.lean)));
    const top = [at(left, -0.5), at(right, -0.5)],
      bottom = [at(left, 0.5), at(right, 0.5)];
    if ([top, bottom].some(([l, r]) => r - l < minWidth * 0.5)) continue;
    regions.push({ top, bottom, width });
  }
  // A wall, a cover or a multi-row image should keep the full-frame reader.
  return regions.length >= 2 &&
    regions.length <= 32 &&
    regions.reduce((sum, b) => sum + b.width, 0) >= 0.7 * w
    ? regions
    : [];
}

// Resample each scan line between the two seams, correcting modest lean.
export function cropSpine(source, box) {
  const crop = document.createElement("canvas");
  crop.height = Math.min(1500, source.height);
  crop.width = Math.max(
    1,
    Math.round((box.width * crop.height) / source.height),
  );
  const ctx = crop.getContext("2d");
  const inset = Math.max(1, Math.floor(box.width * 0.04));
  for (let y = 0; y < crop.height; y++) {
    const [l, r] = box.top.map(
      (x, i) => x + ((box.bottom[i] - x) * y) / crop.height,
    );
    ctx.drawImage(
      source,
      l + inset,
      (y * source.height) / crop.height,
      Math.max(1, r - l - 2 * inset),
      source.height / crop.height,
      0,
      y,
      crop.width,
      1,
    );
  }
  return crop;
}

// Rotate a horizontal stack into the same coordinate system as upright books.
// Keep the original canvas untouched when both attempts fail.
export function shelfLayout(source, rotated) {
  const pixels = (canvas) =>
    canvas
      .getContext("2d", { willReadFrequently: true })
      .getImageData(0, 0, canvas.width, canvas.height);
  let frame = pixels(source),
    boxes = detectSpines(frame);
  // Aligned decorations on stacked books can look like two long seams.
  // Compare how much of each view is covered by plausible narrow spines.
  const coverage = (regions, image) =>
    regions.reduce(
      (sum, b) => sum + (b.width <= image.height * 0.34 ? b.width : 0),
      0,
    ) / image.width;
  const upright = coverage(boxes, frame);
  if (upright < 0.7) {
    rotateShelf(rotated, source);
    const other = pixels(rotated);
    const horizontal = detectSpines(other);
    if (
      horizontal.length &&
      (!boxes.length || coverage(horizontal, other) > upright + 0.15)
    )
      return {
        frame: other,
        boxes: horizontal,
        stacked: true,
        source: rotated,
      };
  }
  return { frame, boxes, stacked: false, source };
}
function rotateShelf(canvas, source) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  canvas.width = source.height;
  canvas.height = source.width;
  ctx.setTransform(0, 1, -1, 0, canvas.width, 0);
  ctx.drawImage(source, 0, 0);
  ctx.resetTransform();
}
