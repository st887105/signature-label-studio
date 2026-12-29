import { getSize, sizes } from './sizes.js?v=1.7.0';

// A4 排版，單位 mm。預覽、張數、頁數、PDF 與 Word 都用這裡算出的位置。
export const PAPER = { width: 210, height: 297 };
const SLACK = 1e-6;

// 依清單順序由左到右、由上到下排，每列高度取該列最高的標籤，放不下就換列或換頁。
// misfits：連空白頁都放不下的標籤（尺寸大於邊界內的範圍）。
export function arrange(items, margins) {
  const right = PAPER.width - margins.right + SLACK;
  const bottom = PAPER.height - margins.bottom + SLACK;
  const pages = [[]];
  const misfits = [];
  let x = margins.left;
  let y = margins.top;
  let row = 0;
  items.forEach((item, index) => {
    const { width, height } = getSize(item.size);
    if (margins.left + width > right || margins.top + height > bottom) return misfits.push(index);
    if (row && x + width > right) {
      x = margins.left;
      y += row + margins.gapY;
      row = 0;
    }
    if (y + height > bottom) {
      pages.push([]);
      x = margins.left;
      y = margins.top;
      row = 0;
    }
    pages.at(-1).push({ index, x, y, width, height });
    x += width + margins.gapX;
    row = Math.max(row, height);
  });
  return { pages, misfits };
}

// 整頁都放同一種尺寸時的欄數與列數。
export function grid({ width, height }, margins) {
  const fit = (paper, before, after, size, gap) => Math.max(0, Math.floor((paper - before - after + gap + SLACK) / (size + gap)));
  return {
    cols: fit(PAPER.width, margins.left, margins.right, width, margins.gapX),
    rows: fit(PAPER.height, margins.top, margins.bottom, height, margins.gapY)
  };
}

export const sizeName = id => {
  const { label, width, height } = getSize(id);
  return `${label} ${width} × ${height} mm`;
};

// 「特大 1、一般 2」
export function countSizes(items) {
  return sizes
    .map(size => [size.label, items.filter(item => getSize(item.size) === size).length])
    .filter(([, count]) => count)
    .map(([label, count]) => `${label} ${count}`)
    .join('、');
}
