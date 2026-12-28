// 去背：先從四個角落判斷背景色，再由圖片邊緣往內清除。圖案內部的同色區塊不會被連帶清掉。
// 只處理像素資料，不碰畫面，全程在瀏覽器內計算。

export const DEFAULT_STRENGTH = 35;
const tolerance = strength => 2 + strength * .36;
const FRAME = 4;

const linear = Float32Array.from({ length: 256 }, (_, value) => {
  const v = value / 255;
  return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
});

function toLab(data) {
  const lab = new Float32Array(data.length / 4 * 3);
  const f = t => t > .008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116;
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    const r = linear[data[i]];
    const g = linear[data[i + 1]];
    const b = linear[data[i + 2]];
    const x = f((.4124 * r + .3576 * g + .1805 * b) / .9505);
    const y = f(.2126 * r + .7152 * g + .0722 * b);
    const z = f((.0193 * r + .1192 * g + .9505 * b) / 1.089);
    lab[j] = 116 * y - 16;
    lab[j + 1] = 500 * (x - y);
    lab[j + 2] = 200 * (y - z);
  }
  return lab;
}

const gap = (lab, p, color) => Math.hypot(lab[p * 3] - color[0], lab[p * 3 + 1] - color[1], lab[p * 3 + 2] - color[2]);

function middle(lab, pixels) {
  return [0, 1, 2].map(channel => pixels.map(p => lab[p * 3 + channel]).sort((a, b) => a - b)[pixels.length >> 1]);
}

function ring(width, height, inset) {
  const pixels = [];
  for (let x = inset; x < width - inset; x++) pixels.push(inset * width + x, (height - 1 - inset) * width + x);
  for (let y = inset + 1; y < height - 1 - inset; y++) pixels.push(y * width + inset, y * width + width - 1 - inset);
  return pixels;
}

const share = (pixels, test) => pixels.filter(test).length / pixels.length;

// kind：plain 單純背景、clear 原本就透明、busy 背景複雜（多半是照片）。
export function analyse({ data, width, height }) {
  const lab = toLab(data);
  const count = width * height;
  const small = Math.min(width, height);
  const inset = small > 40 ? FRAME : 0;
  const patch = Math.max(2, Math.round(small * .012));
  const corners = [[inset, inset], [width - inset - patch, inset], [inset, height - inset - patch], [width - inset - patch, height - inset - patch]]
    .map(([left, top]) => {
      const pixels = [];
      for (let y = Math.max(0, top); y < Math.min(height, top + patch); y++) {
        for (let x = Math.max(0, left); x < Math.min(width, left + patch); x++) pixels.push(y * width + x);
      }
      const color = middle(lab, pixels);
      return { color, even: pixels.reduce((sum, p) => sum + gap(lab, p, color), 0) / pixels.length < 6 };
    });
  const even = corners.filter(corner => corner.even);
  const colors = [];
  for (const { color } of even.length ? even : corners) {
    if (!colors.some(other => Math.hypot(...other.map((v, i) => v - color[i])) < 6)) colors.push(color);
  }

  // 螢幕擷取常帶到視窗的細外框，整圈同色就一起當成背景。
  const outer = ring(width, height, 0);
  const line = middle(lab, outer);
  const framed = inset > 0 && share(outer, p => gap(lab, p, line) < 6) > .85
    && !colors.some(color => Math.hypot(...color.map((v, i) => v - line[i])) < 6)
    && share(ring(width, height, inset), p => gap(lab, p, line) < 6) < .5;

  const distance = new Float32Array(count);
  let see = 0;
  for (let p = 0; p < count; p++) {
    if (data[p * 4 + 3] < 16) see++;
    else distance[p] = Math.min(...colors.map(color => gap(lab, p, color)));
  }
  const near = share(ring(width, height, inset), p => distance[p] < 14);
  const plain = even.length >= 3 && (near >= .75 || (even.length === 4 && colors.length === 1));
  const kind = see / count > .02 ? 'clear' : plain ? 'plain' : 'busy';
  return { data, width, height, lab, distance, kind, framed };
}

function mark({ width, height, lab, distance, framed }, strength, inside) {
  const count = width * height;
  const limit = tolerance(strength);
  const away = new Uint8Array(count);
  const queue = new Int32Array(count);
  let head = 0;
  let tail = 0;
  const add = p => { away[p] = 1; queue[tail++] = p; };
  if (framed) {
    for (let i = 0; i < FRAME; i++) for (const p of ring(width, height, i)) if (!away[p]) add(p);
  } else {
    for (const p of ring(width, height, 0)) if (!away[p] && distance[p] < limit) add(p);
  }
  const visit = (from, p) => {
    if (away[p]) return;
    // 漸層與陰影：和背景差得稍多，但與相鄰像素幾乎連續時也算背景。
    if (distance[p] < limit || (distance[p] < limit * 1.8
      && Math.hypot(lab[p * 3] - lab[from * 3], lab[p * 3 + 1] - lab[from * 3 + 1], lab[p * 3 + 2] - lab[from * 3 + 2]) < 1.2)) add(p);
  };
  const spread = () => {
    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      if (x) visit(p, p - 1);
      if (x < width - 1) visit(p, p + 1);
      if (p >= width) visit(p, p - width);
      if (p < count - width) visit(p, p + width);
    }
  };
  spread();
  if (inside) {
    for (let p = 0; p < count; p++) if (!away[p] && distance[p] < limit * .7) add(p);
    spread();
  }
  return away;
}

// JPG 壓縮留下的零星雜點。
function dropSpecks(away, width, height) {
  const count = width * height;
  const smallest = Math.max(3, Math.round(count * 1.5e-5));
  const seen = Uint8Array.from(away);
  const queue = new Int32Array(count);
  for (let start = 0; start < count; start++) {
    if (seen[start]) continue;
    let head = 0;
    let tail = 0;
    seen[start] = 1;
    queue[tail++] = start;
    while (head < tail) {
      const p = queue[head++];
      const x = p % width;
      for (const [ok, next] of [[x, p - 1], [x < width - 1, p + 1], [p >= width, p - width], [p < count - width, p + width]]) {
        if (ok && !seen[next]) { seen[next] = 1; queue[tail++] = next; }
      }
    }
    if (tail <= smallest) for (let i = 0; i < tail; i++) away[queue[i]] = 1;
  }
}

export function cut(analysis, { strength = DEFAULT_STRENGTH, inside = false } = {}) {
  const { data, width, height } = analysis;
  const count = width * height;
  const away = mark(analysis, strength, inside);
  dropSpecks(away, width, height);
  const out = new Uint8ClampedArray(data);

  // 邊緣兩圈像素混了背景色：算回原本的顏色與透明度，換到深色底才不會留白邊。
  const depth = new Uint8Array(count);
  const edge = [];
  for (let level = 1; level <= 2; level++) {
    const found = [];
    for (let p = 0; p < count; p++) {
      if (away[p] || depth[p]) continue;
      const x = p % width;
      const touches = q => (level === 1 ? away[q] : depth[q] === 1);
      if ((x && touches(p - 1)) || (x < width - 1 && touches(p + 1)) || (p >= width && touches(p - width)) || (p < count - width && touches(p + width))) found.push(p);
    }
    for (const p of found) { depth[p] = level; edge.push(p); }
  }
  for (const p of edge) {
    const x = p % width;
    const y = (p - x) / width;
    const back = [0, 0, 0];
    let backs = 0;
    const near = [];
    for (let ny = Math.max(0, y - 3); ny <= Math.min(height - 1, y + 3); ny++) {
      for (let nx = Math.max(0, x - 3); nx <= Math.min(width - 1, x + 3); nx++) {
        const q = ny * width + nx;
        if (away[q]) {
          if (data[q * 4 + 3] < 16) continue;
          for (let c = 0; c < 3; c++) back[c] += data[q * 4 + c];
          backs++;
        } else if (Math.abs(nx - x) < 3 && Math.abs(ny - y) < 3) near.push(q);
      }
    }
    if (!backs) continue;
    for (let c = 0; c < 3; c++) back[c] /= backs;
    let front = p;
    let far = -1;
    for (const q of near) {
      const size = Math.hypot(data[q * 4] - back[0], data[q * 4 + 1] - back[1], data[q * 4 + 2] - back[2]);
      if (size > far) { far = size; front = q; }
    }
    if (far < 30) continue;
    let dot = 0;
    for (let c = 0; c < 3; c++) dot += (data[p * 4 + c] - back[c]) * (data[front * 4 + c] - back[c]);
    const alpha = Math.max(0, Math.min(1, dot / (far * far)));
    const stray = Math.hypot(...[0, 1, 2].map(c => data[p * 4 + c] - back[c] - alpha * (data[front * 4 + c] - back[c])));
    if (alpha > .86 || stray > 48) continue;
    for (let c = 0; c < 3; c++) out[p * 4 + c] = alpha < .05 ? data[front * 4 + c] : back[c] + (data[p * 4 + c] - back[c]) / alpha;
    out[p * 4 + 3] = Math.min(data[p * 4 + 3], Math.round(alpha * 255));
  }

  let gone = 0;
  for (let p = 0; p < count; p++) if (away[p]) { out[p * 4 + 3] = 0; gone++; }
  return { data: out, width, height, removed: gone / count };
}

// 有內容的範圍。去背後裁掉透明邊，圖案在標籤上才不會縮得很小。
export function bounds({ data, width, height }) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let p = 0; p < width * height; p++) {
    if (data[p * 4 + 3] < 16) continue;
    const x = p % width;
    const y = (p - x) / width;
    if (x < left) left = x;
    if (x > right) right = x;
    if (y < top) top = y;
    if (y > bottom) bottom = y;
  }
  if (right < 0) return null;
  return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
}
