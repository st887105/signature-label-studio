const themes = {
  black: {
    top: '#29231e', bottom: '#090909', ink: '#fff3d3', name: '#fff9e8',
    outline: '#cc4216', divider: '#edd88f', wave: '#ea6b20'
  },
  pink: {
    top: '#ffe0e9', bottom: '#ed77a8', ink: '#671324', name: '#fff9ec',
    outline: '#ac163e', divider: '#a6454e', wave: '#c53565'
  },
  white: {
    top: '#ffffff', bottom: '#ffffff', ink: '#2a2117', name: '#241a11',
    outline: '#ffffff', divider: '#92723c', wave: '#c5a467'
  }
};
const font = 'Noto Sans CJK TC, PingFang TC, Microsoft JhengHei, sans-serif';
const measure = document.createElement('canvas').getContext('2d');
const frame = 'M5.1.48h64.8c1.35 0 1.45 1.6 2.65 2.12l1.16.51c.62.28.81.65.81 1.32v9.14c0 .67-.19 1.04-.81 1.32l-1.16.51c-1.2.52-1.3 2.12-2.65 2.12H5.1c-1.35 0-1.45-1.6-2.65-2.12l-1.16-.51c-.62-.28-.81-.65-.81-1.32V4.43c0-.67.19-1.04.81-1.32l1.16-.51C3.65 2.08 3.75.48 5.1.48Z';

function escapeXml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  return new TextDecoder().decode(new TextEncoder().encode(value))
    .replace(/[\u0000-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"']/g, char => entities[char]);
}

function textLine(value, x, y, available, size, fill, outline = 'none', italic = false) {
  const slant = italic ? 'italic' : 'normal';
  measure.font = `${slant} 900 ${size * 10}px ${font}`;
  const width = measure.measureText(value).width / 10;
  const fitted = (size * Math.min(1, available / Math.max(width, 1))).toFixed(2);
  return `<text x="${x}" y="${y}" dominant-baseline="central" text-anchor="middle" font-size="${fitted}" font-style="${slant}" font-weight="900" fill="${fill}" stroke="${outline}" stroke-width=".6" stroke-linejoin="round" paint-order="stroke">${escapeXml(value)}</text>`;
}

function sections({ name, team, source, logo }) {
  const visible = [
    { type: 'source', value: source, weight: .95 },
    { type: 'team', value: team, weight: 1.05, logo },
    { type: 'name', value: name, weight: 1.2 }
  ].filter(item => item.value || item.logo);
  const total = visible.reduce((sum, item) => sum + item.weight, 0);
  let start = 3.7;
  return visible.map(item => {
    const width = 67.6 * item.weight / total;
    const section = { ...item, start, width };
    start += width;
    return section;
  });
}

function renderSection(section, colors) {
  const { type, value, start, width, logo } = section;
  const center = start + width / 2;
  if (type === 'name') {
    return textLine(value, center, 8.8, width - 3.4, 7.75, colors.name, colors.outline, true);
  }
  if (type === 'source') {
    const dated = /^(\d{4})\s+(.+)$/u.exec(value) ?? /^(\d{4})([^\d\s].+)$/u.exec(value);
    return dated
      ? textLine(dated[1], center, 5.8, width - 3.6, 3.5, colors.ink, 'none', true)
        + textLine(dated[2], center, 11, width - 3.6, 4.45, colors.ink)
      : textLine(value, center, 8.9, width - 3.6, 4.65, colors.ink);
  }
  if (!logo) return textLine(value, center, 8.9, width - 3.5, 5.12, colors.ink, 'none', true);
  const icon = value ? Math.min(9.2, width * .32) : 11.6;
  const x = value ? start + 1.8 : center - icon / 2;
  const y = (18 - icon) / 2;
  const badge = `<image href="${logo}" x="${x}" y="${y}" width="${icon}" height="${icon}" preserveAspectRatio="xMidYMid meet"/>`;
  const textStart = x + icon + 1.1;
  const textWidth = start + width - 1.8 - textStart;
  return badge + (value ? textLine(value, textStart + textWidth / 2, 8.9, textWidth, 5, colors.ink, 'none', true) : '');
}

export function makeLabel(data) {
  const colors = themes[data.theme];
  const layout = sections(data);
  const rules = layout.slice(1).map(({ start }) =>
    `<path d="M${start + .75} 3.1l-1.5 11.5" fill="none" stroke="${colors.divider}" stroke-width=".23"/>`).join('');
  const name = layout.find(section => section.type === 'name');
  const ribbon = name && data.theme !== 'white'
    ? `<path d="M${Math.max(5, name.start - 6)} 15.6Q${name.start + 4} 12.65 ${name.start + 12} 14.65T69.9 14.35Q63 16.87 ${name.start + 12} 15.78Q${name.start + 2} 14.7 ${Math.max(5, name.start - 6)} 15.6Z" fill="${colors.wave}"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="75mm" height="18mm" viewBox="0 0 75 18" role="img" aria-label="簽名球收藏標籤預覽" xml:lang="zh-Hant-TW">
<defs>
  <linearGradient id="label-face" x2="0%" y2="100%"><stop stop-color="${colors.top}"/><stop offset=".68" stop-color="${colors.bottom}"/><stop offset="1" stop-color="${colors.bottom}"/></linearGradient>
  <linearGradient id="label-frame" x2="17%" y2="100%"><stop stop-color="#8c4b12"/><stop offset=".16" stop-color="#ffd76c"/><stop offset=".27" stop-color="#fff4ba"/><stop offset=".40" stop-color="#c68b27"/><stop offset=".57" stop-color="#76400d"/><stop offset=".72" stop-color="#f7ba43"/><stop offset=".9" stop-color="#fff1ad"/><stop offset="1" stop-color="#ac6518"/></linearGradient>
  <linearGradient id="label-highlight" gradientUnits="userSpaceOnUse" x1="0" x2="22"><stop stop-color="#ffefaf" stop-opacity="0"/><stop offset=".5" stop-color="#fff9db"/><stop offset="1" stop-color="#ffefaf" stop-opacity="0"/></linearGradient>
</defs>
<path d="${frame}" fill="url(#label-face)" stroke="#784517" stroke-width=".86"/>
<path d="${frame}" fill="none" stroke="url(#label-frame)" stroke-width=".74"/>
<path d="${frame}" transform="translate(1.2 1.02) scale(.968 .887)" fill="none" stroke="#e7b744" stroke-width=".28"/>
<path d="M0 .75h22" transform="translate(11 0)" stroke="url(#label-highlight)" stroke-width=".28"/>
<path d="M0 17.25h22" transform="translate(38 0)" stroke="url(#label-highlight)" stroke-width=".28"/>
${ribbon}
${rules}
<g font-family="${font}">${layout.map(section => renderSection(section, colors)).join('')}</g>
</svg>`;
}
