import { teamColors } from './team-colors.js?v=1.21.0';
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
const nameFont = 'Microsoft JhengHei, PingFang TC, Noto Sans TC, Noto Sans CJK TC, sans-serif';
const latinNameFont = 'Segoe UI, Helvetica Neue, Arial, sans-serif';
function nameMetrics(value){
  const latin=isLatin(value);
  const family=latin?latinNameFont:nameFont;
  measure.font='700 100px '+family;
  const metrics=measure.measureText(value);
  const gap=latin ? .035 : .085;
  const extra=Math.max(0,Array.from(value).length-1)*gap;
  const ink=Math.max(metrics.width,2*((metrics.actualBoundingBoxRight||0)-metrics.width/2),
    metrics.width+2*(metrics.actualBoundingBoxLeft||0))/100;
  return {family,gap,width:Math.max(.1,ink+extra)};
}
function renderName(value,y,available,cap,theme,colors){
  const {family,gap,width}=nameMetrics(value);
  const size=Math.min(cap,available/width);
  const spacing=Array.from(value).length>1?gap*size:0;
  const fill=theme==='team'?colors.ink:theme==='pink'?'#5c0828':theme==='white'?'#201a15':'#fff9e7';
  return `<text class="name-glyph" x="37.5" dx="${spacing/2}" y="${y}" dominant-baseline="central" text-anchor="middle" font-size="${size}" font-weight="700" font-family="${family}" letter-spacing="${spacing}" fill="${fill}">${escapeXml(value)}</text>`;
}
const measure = document.createElement('canvas').getContext('2d');
const frame = 'M5.1.48h64.8c1.35 0 1.45 1.6 2.65 2.12l1.16.51c.62.28.81.65.81 1.32v9.14c0 .67-.19 1.04-.81 1.32l-1.16.51c-1.2.52-1.3 2.12-2.65 2.12H5.1c-1.35 0-1.45-1.6-2.65-2.12l-1.16-.51c-.62-.28-.81-.65-.81-1.32V4.43c0-.67.19-1.04.81-1.32l1.16-.51C3.65 2.08 3.75.48 5.1.48Z';

// 同一頁會同時放多張標籤，id 必須各自獨立，否則清單會畫出第一張的姓名與配色。
const localIds = /(id="|href="#|url\(#)(reverse-wordmark|plaque-clip|pink-checks|label-face|label-frame|label-highlight|badge-edge|year-laurel)(?=[")])/g;
let serial = 0;

function escapeXml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  return new TextDecoder().decode(new TextEncoder().encode(value))
    .replace(/[\u0000-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"']/g, char => entities[char]);
}

function textLine(value, x, y, available, size, fill, { outline = 'none', stroke = .6, italic = false, family = font } = {}) {
  const slant = italic ? 'italic' : 'normal';
  measure.font = `${slant} 900 ${size * 10}px ${family}`;
  const width = measure.measureText(value).width / 10;
  const fitted = (size * Math.min(1, available / Math.max(width, 1))).toFixed(2);
  const glyph = `x="${x}" y="${y}" dominant-baseline="central" text-anchor="middle" font-size="${fitted}" font-style="${slant}" font-weight="900" font-family="${family}"`;
  return `<text ${glyph} fill="${fill}" stroke="${outline}" stroke-width="${stroke}" stroke-linejoin="round" paint-order="stroke">${escapeXml(value)}</text>`;
}

function sections({ name, team, source, logo, brandLogo, cheer, year, brandId, cheerLogo }) {
  const dated = /^(\d{4})(?=\s|[^\d])\s*(.+)$/u.exec(source);
  const eventYear = year || dated?.[1] || '';
  const eventTitle = dated?.[2] || source;
  const visible = [
    { type: 'source', value: eventTitle, year: eventYear, weight: 1.18, logo: brandLogo, brandId },
    { type: 'team', value: team, cheer, weight: logo && cheerLogo ? 1.3 : .95, logo: logo || cheerLogo, secondLogo: logo && cheerLogo },
    { type: 'name', value: name, weight: 1.55 }
  ].filter(item => item.value || item.logo || item.year || item.cheer);
  return visible;
}

// 內框可用高度（mm）。活動區的圖與文字整組置中，並依格子大小縮放。
const usable = 13.1;

function textWidth(value, italic = false) {
  measure.font = `${italic ? 'italic' : 'normal'} 900 100px ${font}`;
  return measure.measureText(value).width / 100;
}

// 圖片都存成 PNG，寬高就在檔頭，不必等圖片載入。
function aspect(href) {
  const head = /^data:image\/png;base64,([A-Za-z0-9+/]{32})/.exec(href);
  if (!head) return 1;
  const bytes = Uint8Array.from(atob(head[1]), char => char.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  return (view.getUint32(16) / view.getUint32(20)) || 1;
}

// 粉金版短文字的緞帶兩側放星星；長文字把空間留給字。
const hasStars = (value, pink) => pink && [...value].length <= 6;

// 決定圖、緞帶與年份的大小：先依圖形分配高度，被寬度卡住的一方把空間讓給另一方。
function fitSource({ value, year, logo }, width, pink) {
  const room = Math.min(44, width - 2.15);
  const ratio = logo ? aspect(logo) : 0;
  const wide = Math.min(1, Math.max(0, (ratio - 1.2) / 2.4));
  const gap = logo ? .45 : .8;
  // 每 1 mm 字級佔的高度：緞帶含弧度 1.63，年份 0.88。
  const unit = (value ? 1.63 : 0) + (year ? (value ? .88 : .74) : 0);
  if (!unit) {
    const height = Math.min(11.6, room / ratio);
    return { logoWidth: height * ratio, logoHeight: height, gap };
  }
  const largest = logo ? 5 : 5.6;
  const most = value
    ? Math.min(largest, hasStars(value, pink) ? room / (textWidth(value) + 2.35) : room / (textWidth(value) + 1.1))
    : Math.min(largest, (room - 1) / textWidth(year, true));
  if (!logo) {
    // 沒有圖：緞帶盡量撐滿寬度，剩下的高度給年份。
    const space = usable - (year ? gap : 0);
    const size = Math.min(most, space / (1.63 + (year ? .88 : 0)));
    const widest = pink ? room / 6.2 : (room - 1) / (textWidth(year || '0', true));
    const yearSize = year ? Math.min(widest, Math.max(size * 1.19, 4.6), (space - size * 1.63) / .74) : 0;
    return { logoWidth: 0, logoHeight: 0, gap, size, yearSize, room };
  }
  const space = usable - gap * ((value ? 1 : 0) + (year ? 1 : 0));
  const share = value && year ? .42 - .035 * wide : value ? .58 - .1 * wide : .68 - .06 * wide;
  let logoHeight = Math.min(share * space, room / ratio);
  const size = Math.min(most, (space - logoHeight) / unit);
  // 活動名稱很長、字被縮小時，年份仍保留看得清楚的大小。
  const yearSize = !year ? 0 : value ? Math.max(size * 1.19, 2.9) : size;
  logoHeight = Math.min(room / ratio, space - (value ? size * 1.63 : 0) - yearSize * .74, space * (share + .12));
  return { logoWidth: logoHeight * ratio, logoHeight, gap, size, yearSize, room };
}

const graphemes = value => typeof Intl.Segmenter === 'function'
  ? [...new Intl.Segmenter('zh-Hant', { granularity: 'grapheme' }).segment(value)].map(part => part.segment)
  : [...value];

// 沿著緞帶的弧線逐字擺放並跟著轉角度。不用 textPath，預覽、PNG、PDF、Word 畫出來才會一致。
// 弧線是拋物線：中央在 (center, middle)，左右兩端往下 sag，全寬 band。
function arcText(value, center, middle, band, sag, size, fill) {
  const curve = 4 * sag / (band * band);
  const total = textWidth(value) * size;
  let before = '';
  return graphemes(value).map(glyph => {
    const from = textWidth(before) * size;
    before += glyph;
    const along = (from + textWidth(before) * size) / 2 - total / 2;
    let x = along;
    for (let i = 0; i < 4; i++) x = along / Math.sqrt(1 + (2 * curve * x) ** 2 / 3);
    if (!glyph.trim()) return '';
    const turn = Math.atan(2 * curve * x) * 180 / Math.PI;
    return `<text transform="translate(${(center + x).toFixed(3)} ${(middle + curve * x * x).toFixed(3)}) rotate(${turn.toFixed(2)})" x="0" y="0" dominant-baseline="central" text-anchor="middle" font-size="${size.toFixed(3)}" font-weight="900" font-family="${font}" fill="${fill}" stroke="${fill}" stroke-width=".12" stroke-linejoin="round" paint-order="stroke">${escapeXml(glyph)}</text>`;
  }).join('');
}

// 只在透明圖案的邊緣加淡陰影，保留原始圖案與人像色彩。
const edge = theme => theme === 'team' ? ' filter="url(#badge-edge)"' : '';

function renderSource(section, colors, theme) {
  const { value, start, width, logo, year, brandId } = section;
  const center = start + width / 2;
  if (!logo && !value) return textLine(year, center, 9, width - 3.5, Math.min(7.6, (width - 3.6) / textWidth(year, true)), colors.ink, { italic: true });

  const pink = theme === 'pink';
  const { logoWidth, logoHeight, gap, size = 0, yearSize = 0, room } = fitSource(section, width, pink);
  const scale = size / 2.9;
  const total = (logo ? logoHeight : 0) + (value ? (logo ? gap : 0) + size * 1.63 : 0) + (year ? gap + yearSize * .74 : 0);
  let top = 9 - total / 2;

  let picture = '';
  if (logo) {
    // STANCAVE 原檔是白底深灰字：粉金版反白放深色牌，其他版型放圓角白牌，深色底才讀得清楚。
    const plate = brandId === 'stancave';
    const reverse = plate && pink;
    const inset = plate ? logoHeight * (reverse ? .08 : .04) : 0;
    const x = center - logoWidth / 2;
    if (plate) picture = `<rect x="${x.toFixed(2)}" y="${top.toFixed(2)}" width="${logoWidth.toFixed(2)}" height="${logoHeight.toFixed(2)}" rx="${(logoHeight * (reverse ? .46 : .2)).toFixed(2)}" fill="${reverse ? '#201223' : '#ffffff'}" stroke="${reverse ? '#fff6e8' : theme === 'white' || colors.accent ? 'none' : '#fbd379'}" stroke-width=".35"/>`;
    picture += `<image class="brand-badge"${plate ? '' : edge(theme)} href="${logo}" x="${(x + inset * 1.6).toFixed(2)}" y="${(top + inset).toFixed(2)}" width="${(logoWidth - inset * 3.2).toFixed(2)}" height="${(logoHeight - inset * 2).toFixed(2)}" preserveAspectRatio="xMidYMid meet"${reverse ? ' filter="url(#reverse-wordmark)"' : ''}/>`;
    top += logoHeight + gap;
  }

  let ribbon = '';
  if (value) {
    // 緞帶寬度跟著文字，左右留白隨字級放大。
    const stars = hasStars(value, pink);
    const band = Math.min(room, textWidth(value) * size + size * (stars ? 2.9 : 2.2));
    const half = band / 2;
    const left = center - half;
    const y = top + .95 * scale;
    const n = number => number.toFixed(2);
    ribbon = `<path class="event-ribbon" d="M${n(left)} ${n(y)}q${n(half)} ${n(-1.9 * scale)} ${n(band)} 0l${n(-.62 * scale)} ${n(1.85 * scale)} ${n(.62 * scale)} ${n(1.93 * scale)}q${n(-half)} ${n(-1.68 * scale)} ${n(-band)} 0l${n(.62 * scale)} ${n(-1.93 * scale)}Z" fill="${pink ? '#a02465' : theme === 'white' ? '#f1e5cf' : colors.outline}" stroke="${colors.accent || '#fbd379'}" stroke-width=".35"/>`;
    // 緞帶上下緣的中線。
    const middle = y + 1.02 * scale;
    const sag = .895 * scale;
    if (stars) {
      const away = half - 2.1 * scale;
      const drop = 4 * sag * (away / band) ** 2;
      const turn = Math.atan(8 * sag * away / (band * band)) * 180 / Math.PI;
      const star = side => `<path d="M0-.85l.25.55.6.06-.45.4.12.6L0 .44l-.52.32.12-.6-.45-.4.6-.06Z" transform="translate(${n(center + side * away)} ${n(middle + drop)}) rotate(${n(side * turn)}) scale(${n(scale)})"/>`;
      ribbon += `<g fill="#fff0ac">${star(-1)}${star(1)}</g>`;
    }
    ribbon += arcText(value, center, middle, band, sag, size, theme === 'white' ? colors.ink : '#fff9ed');
    top += size * 1.63 + gap;
  }

  let date = '';
  if (year) {
    const y = top + yearSize * .37;
    date = textLine(year, center, y.toFixed(2), room - 1, yearSize, colors.ink, { outline: colors.ink, stroke: .12, italic: true });
    if (pink) {
      const grow = yearSize / 3.45;
      const away = Math.min(textWidth(year, true) * yearSize / 2 + 2.9 * grow, room / 2 - 3.55 * grow);
      date += `<g fill="#fbc454" stroke="#a95d1b" stroke-width=".12"><path id="year-laurel" transform="translate(${(center - away).toFixed(2)} ${(y + .9 * grow).toFixed(2)}) scale(${grow.toFixed(3)})" d="M.8.55Q-1.9.55-2.45-2.1l.38-.1Q-1.66-.26.8.33ZM-1.63-.3q-1.27.15-1.66-.9 1.07-.2 1.66.9Zm-.6-1.03q-1.17-.22-1.3-1.3 1.13.09 1.3 1.3ZM-.6.32Q-1.93.4-2.57-.26-1.38-.52-.6.32Z"/><use href="#year-laurel" transform="translate(${center * 2} 0) scale(-1 1)"/></g>`;
    }
  }
  return picture + ribbon + date;
}

function renderTeam(section, colors, theme) {
  const { value, cheer, start, width, logo, secondLogo } = section;
  const center = start + width / 2;
  const lines = [value, cheer].filter(Boolean);
  const count = lines.length;
  const boxWidth = Math.min(secondLogo ? 21 : theme === 'pink' ? 17.1 : 16.7, width - (secondLogo ? 2 : 1.05));
  const boxHeight = theme === 'team'
    ? (count === 2 ? 8.55 : count === 1 ? 11 : 14.25)
    : (count === 2 ? 9.9 : count === 1 ? 12.15 : 14.65);
  const y = count ? (theme === 'team' ? 1.85 : 1.5) : (18 - boxHeight) / 2;
  const logos = [secondLogo, logo].filter(Boolean);
  const gap = logos.length > 1 ? .7 : 0;
  const logoWidth = (boxWidth - gap) / Math.max(1, logos.length);
  const badge = logos.map((href, i) => `<image class="team-badge"${edge(theme)} href="${href}" x="${center - boxWidth / 2 + i * (logoWidth + gap)}" y="${y}" width="${logoWidth}" height="${boxHeight}" preserveAspectRatio="xMidYMid meet"/>`).join('');
  const outline = theme === 'pink' ? '#fff9ec' : 'none';
  const text = lines.map((line, i) => {
    // 隊名與應援團名各佔一行，間距需容納粉金版的白色描邊。
    const baseline = logo ? (count === 2 ? 11.95 + i * 2.65 : theme === 'team' ? 14.35 : 14.65) : (count === 2 ? 6.1 + i * 5.6 : 8.9);
    const size = logo ? (count === 2 ? (i === 1 ? 2.1 : 2.9) : theme === 'team' ? 2.98 : 3.34) : (i === 0 ? 5.2 : 4.2);
    return textLine(line, center, baseline, width - (count===2 && i===1 ? 2.55 : 1.8), size, colors.ink, { outline, stroke: .46, italic: i === 1 });
  }).join('');
  return badge + text;
}

const isLatin = value => /^[\x20-\x7e]+$/u.test(value);
const nameSize = (value, pink) => isLatin(value) ? (pink ? 12 : 10.65) : (pink ? 12.6 : 10.3);

// Reserve space for the actual name, including letter spacing and side bearings.
// The SVG viewport fits each portrait uniformly, including wide hand gestures.
function fitPortrait(name,photo,team,theme){
  const latin=isLatin(name.value);
  const cap=name.number?7.65:nameSize(name.value,theme==='pink');
  const ink=nameMetrics(name.value).width*cap;
  const limit=team?.secondLogo?13.7:16.6;
  const reserved=Math.min(limit,Math.max(11.5,ink));
  name.available=reserved;
  const left=37.5+reserved/2+(latin?2.05:1.65);
  const right=team?(team.secondLogo?57.7:60.25):71.3;
  const width=Math.min(16.5,right-left);
  photo.start=left+Math.min(1.1,(right-left-width)/2);
  photo.width=width;
  if(team)Object.assign(team,{start:right+.32,width:71.65-right-.32});
}
function renderSection(section, colors, theme) {
  const { type, value, start, width } = section;
  if (type === 'source') return renderSource(section, colors, theme);
  if (type === 'team') return renderTeam(section, colors, theme);
  if (type === 'photo') return `<image class="portrait"${edge(theme)} href="${value}" x="${start}" y="${theme === 'team' ? 1.94 : 1.5}" width="${width}" height="${theme === 'team' ? 14.12 : 15}" preserveAspectRatio="${section.head ? "xMidYMid" : "xMidYMax"} meet"/>`;
  const available = section.available ?? (width - (theme === 'pink' ? 3.15 : 3.9));
  // 隊色版的背號獨立縮放，避免長姓名把背號一併縮小。
  const numberSize = theme === 'team' ? 2.65 : Math.min(2.65, available * .62 / nameMetrics(value).width);
  const caption = section.number ? textLine(section.number,37.5,13.55,available,numberSize,colors.ink,{family:latinNameFont,italic:true}) : '';
  if (!value) return textLine(section.number,37.5,9,available,3,colors.ink);
  return caption + renderName(value,section.number ? 6.85 : 8.95,available,section.number ? 7.65 : nameSize(value,theme==='pink'),theme,colors);
}

export function makeLabel(data) {
  const auto = data.theme === 'team';
  const colors = auto ? teamColors(data) : themes[data.theme];
  const parts = sections(data);
  const source = parts.find(s=>s.type==='source');
  const team = parts.find(s=>s.type==='team');
  const number = String(data.jersey ?? '').trim().replace(/^#+/,'');
  const name = parts.find(s=>s.type==='name') || (number ? {type:'name',value:''} : null);
  const photo = /^data:image[/](webp|png|jpeg);base64,[a-zA-Z0-9+/]+=*$/.test(data.portrait||'')
    ? {type:'photo',value:data.portrait,head:data.frame==="head"} : null;
  if (data.theme === "stadium") return stadiumLabel({source,team,name,photo,number});
  const layout = [source,name,photo,team].filter(Boolean);
  if (name) {
    // Equal margins keep the name centred even when one side is empty.
    const side = photo && team ? (team.secondLogo ? 25 : 22.5) : source || team ? 19 : photo ? 14 : 0;
    Object.assign(name,{start:3.7+side,width:67.6-2*side,number:number?'#'+number:''});
    if(source) Object.assign(source,{start:3.7,width:side});
    if(photo) fitPortrait(name,photo,team,data.theme);
    else if(team) Object.assign(team,{start:71.3-side,width:side});
  } else {
    let left=3.7;
    for (const part of layout) {
      part.start=left;
      part.width=67.6/layout.length;
      left+=part.width;
    }
  }
  const rules = layout.slice(1).filter(part=>part!==photo&&!(photo&&part===team)).map(({start}) =>
    `<path d="M${start + .75} 2.95l-1.3 12.1" fill="none" stroke="${colors.divider}" stroke-width=".23"/>`).join('');

  const pinkDecor = data.theme === 'pink' && layout.length
    ? `<path d="${frame}" fill="url(#pink-checks)"/>
<path d="M1 15.5Q10 18 22 16M50 16.6Q62 19 74 11" fill="none" stroke="#fff6f8" stroke-width=".43" opacity=".54" clip-path="url(#plaque-clip)"/>`
    : '';
  const heart = data.theme === 'pink' && name && !(photo && team)
    ? '<path d="M71.3 12.1c1-1 2.05-.05.78 1.2l-1.26 1.22-.72-1.48c-.61-1.29.66-1.78 1.2-.94Z" fill="none" stroke="#fff8ed" stroke-width=".3"/>'
    : '';
  const id = ++serial;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="75mm" height="18mm" viewBox="0 0 75 18" role="img" aria-label="簽名球收藏標籤預覽" xml:lang="zh-Hant-TW">
<defs>
  ${auto ? `<filter id="badge-edge" color-interpolation-filters="sRGB" x="-12%" y="-12%" width="124%" height="124%">
    <feDropShadow dx="0" dy=".06" stdDeviation=".13" flood-color="${colors.ink}" flood-opacity=".54"/>
  </filter>` : ''}
  <filter id="reverse-wordmark" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  -.5 -.9 -.2 1.46 0"/>
  </filter>
  <clipPath id="plaque-clip"><path d="${frame}"/></clipPath>
  <pattern id="pink-checks" width="4.5" height="4.5" patternUnits="userSpaceOnUse"><path d="M0 0h2.25v2.25H0zM2.25 2.25h2.25v2.25H2.25z" fill="#fff0f6" opacity=".18"/></pattern>
  <linearGradient id="label-face" x2="0%" y2="100%"><stop stop-color="${colors.top}"/><stop offset=".68" stop-color="${colors.bottom}"/><stop offset="1" stop-color="${colors.bottom}"/></linearGradient>
  <linearGradient id="label-frame" x2="17%" y2="100%"><stop stop-color="#8c4b12"/><stop offset=".16" stop-color="#ffd76c"/><stop offset=".27" stop-color="#fff4ba"/><stop offset=".40" stop-color="#c68b27"/><stop offset=".57" stop-color="#76400d"/><stop offset=".72" stop-color="#f7ba43"/><stop offset=".9" stop-color="#fff1ad"/><stop offset="1" stop-color="#ac6518"/></linearGradient>
  <linearGradient id="label-highlight" gradientUnits="userSpaceOnUse" x1="0" x2="22"><stop stop-color="#ffefaf" stop-opacity="0"/><stop offset=".5" stop-color="#fff9db"/><stop offset="1" stop-color="#ffefaf" stop-opacity="0"/></linearGradient>
</defs>
<path d="${frame}" fill="url(#label-face)" stroke="${auto ? colors.inner : '#784517'}" stroke-width=".86"/>
${pinkDecor}
<path d="${frame}" fill="none" stroke="${auto ? colors.accent : 'url(#label-frame)'}" stroke-width=".74"/>
<path d="${frame}" transform="translate(1.2 1.02) scale(.968 .887)" fill="none" stroke="${auto ? colors.inner : '#e7b744'}" stroke-width=".28"/>
${auto ? '' : `<path d="M0 .75h22" transform="translate(11 0)" stroke="url(#label-highlight)" stroke-width=".28"/>
<path d="M0 17.25h22" transform="translate(38 0)" stroke="url(#label-highlight)" stroke-width=".28"/>`}
${heart}
${rules}
<g font-family="${font}">${layout.map(section => renderSection(section, colors, data.theme)).join('')}</g>
</svg>`.replace(localIds, `$1$2-${id}`);
}

// 各欄以 mm 配置，只替有內容的欄位留位置。斜邊上下各偏移 1.85 mm。
function stadiumLabel({source, team, name, photo, number}) {
  const id = ++serial;
  const colors = {ink:'#201916', accent:'#f88620', outline:'#a83e08'};
  const hasTitle = !!(name?.value || number);
  const leftWidth = source ? (photo ? 14 : 17) : 0;
  const portraitWidth = photo ? (source ? 11 : 15) : 0;
  const rightWidth = team ? (team.secondLogo ? 17 : 14) : 0;
  const left = 1 + leftWidth + portraitWidth;
  const right = 74 - rightWidth;
  const spare = hasTitle ? Math.max(0, right-left-50) / 2 : 0;
  const start = left + spare + 1.65;
  const end = right - spare - 1.65;
  const width = end-start;
  const split = start + (number ? (name?.value ? Math.min(15.4,width*.34) : width) : 0);
  const panel = (x,to,fill) =>
    `<path d="M${x+1.85} 2.18H${to+1.85}l-3.7 13.42H${x-1.85}Z" fill="${fill}"/>`;
  let title = '';
  if (number) {
    const mid = (start + split)/2;
    const numeral = textLine(number,mid,8.79,split-start-2.25,10.95,'#fff',
      {family:latinNameFont,italic:true,outline:'#fff',stroke:.13});
    title += panel(start,split+.04,'url(#label-highlight)') +
      `<g transform="translate(.13 .21)" opacity=".68">${numeral.replaceAll('#fff','#712806')}</g>${numeral}`;
  }
  if (name?.value) {
    const center = (split+end)/2;
    const glyph = renderName(name.value,8.76,end-split-3.65,9.55,'team',{ink:'#fff'});
    title += panel(split,end,'#171311') +
      `<g transform="translate(${center-37.5} 0)">${glyph}</g>`;
  }
  const alone = !hasTitle && [source, team, photo].filter(Boolean).length===1;
  const brand = source ? renderSource({...source,start:alone?18:1,width:alone?39:leftWidth},colors,'stadium') : '';
  const badge = team ? renderTeam({...team,start:alone?24:right,width:alone?27:rightWidth},colors,'team') : '';
  const player = photo ? `<image class="portrait" href="${photo.value}" x="${alone?28:1+leftWidth}" y=".48" width="${alone?19:portraitWidth+.7}" height="15.92" preserveAspectRatio="${photo.head?'xMidYMid':'xMidYMax'} meet"/>` : '';
  const truss = Array.from({length:23},(_,i)=>{
    const x = 8 + i*3.45;
    const y = 1.1 + .0047*(x-49)**2;
    return `M${x} ${y}l1.72 1.94 1.73 -1.94m-3.45 0v2.25`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="75mm" height="18mm" viewBox="0 0 75 18" role="img" aria-label="橘黑球場標籤預覽" xml:lang="zh-Hant-TW">
<defs>
  <linearGradient id="label-face" x2="0" y2="1"><stop stop-color="#fffbf1"/><stop offset="1" stop-color="#fbe4c4"/></linearGradient>
  <linearGradient id="label-highlight" x2=".18" y2="1"><stop stop-color="#ffa627"/><stop offset=".56" stop-color="#ff7810"/><stop offset="1" stop-color="#de4905"/></linearGradient>
  <filter id="badge-edge" x="-15%" y="-15%" width="130%" height="130%"><feDropShadow dx="0" dy=".07" stdDeviation=".12" flood-color="#582106" flood-opacity=".38"/></filter>
</defs>
<rect width="75" height="18" fill="url(#label-face)"/>
<g stroke="#cd7025" stroke-width=".135" fill="none" opacity=".24">
  <path d="${truss}M8 9Q49 -6.8 90 9M8 11.15Q49 -4.65 90 11.15M1 10Q35 17 75 9M1 10.6Q35 17.6 75 9.6M1 11.4Q35 18.4 75 10.4"/>
</g>
<path d="M0 0h7L2 16.4H0ZM8 0h.85L3.8 16.4H3Z" fill="#ec8521" opacity=".15"/>
<path d="M0 16.4H75V18H0Z" fill="#ff7612"/>
<path d="M0 16.4H75v.53H0Z" fill="#171311"/>
<path d="M31 17.05l2-1h29l-2 1Z" fill="#ffcf56"/>
<g font-family="${font}" transform="translate(0 .15) scale(1 .91)">${brand}${badge}</g>
${title}${player}
</svg>`.replace(localIds, `$1$2-${id}`);
}

