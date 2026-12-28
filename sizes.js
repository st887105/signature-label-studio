// 單張匯出的五種尺寸。長寬比固定 75:18，外框、背景、隊徽與文字等比例縮放。
export const PX_PER_MM = 20; // 508 dpi
const BASE_SVG = 'width="75mm" height="18mm"';

export const sizes = [
  { id: 'xl', label: '特大', width: 150, height: 36 },
  { id: 'l', label: '大', width: 100, height: 24 },
  { id: 'm', label: '一般', width: 75, height: 18 },
  { id: 's', label: '小', width: 50, height: 12 },
  { id: 'xs', label: '特小', width: 37.5, height: 9 }
];

export function getSize(id) {
  return sizes.find(size => size.id === id) || sizes.find(size => size.id === 'm');
}

export function pixels({ width, height }) {
  return { width: width * PX_PER_MM, height: height * PX_PER_MM };
}

export function describe(size) {
  const px = pixels(size);
  return `${size.width} × ${size.height} mm`
    + `（PNG ${px.width} × ${px.height} px）`;
}

export function sizeSvg(svg, size) {
  return svg.replace(BASE_SVG, `width="${size.width}mm" height="${size.height}mm"`);
}

export function pixelSvg(svg, size) {
  const px = pixels(size);
  return svg.replace(BASE_SVG, `width="${px.width}" height="${px.height}"`);
}
