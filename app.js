import { GAS_URL } from './config.js';
import { makePdf, makePng } from './exports.js';

const themes = {
  black: { background: '#191613', panel: '#2d2319', gold: '#e4bf77', ink: '#fff1d2' },
  pink: { background: '#f4d8df', panel: '#edc1cd', gold: '#845a28', ink: '#432930' },
  white: { background: '#ffffff', panel: '#f5ecd9', gold: '#845b27', ink: '#302319' }
};
const fields = ['name', 'team', 'source'].map(id => document.getElementById(id));
const preview = document.getElementById('preview');
const status = document.getElementById('status');
const palette = document.querySelector('.themes');
const font = 'Noto Sans CJK TC, PingFang TC, Microsoft JhengHei, sans-serif';
const measure = document.createElement('canvas').getContext('2d');

function escapeXml(value) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  return new TextDecoder().decode(new TextEncoder().encode(value))
    .replace(/[\u0000-\u001F\uFFFE\uFFFF]/g, '').replace(/[&<>"']/g, char => entities[char]);
}

function textLine(value, y, size, weight, fill) {
  measure.font = `${weight} ${size * 10}px ${font}`;
  if (measure.measureText(value).width > 570) {
    const units = Array.from(value);
    while (units.length && measure.measureText(units.join('') + '…').width > 570) {
      units.pop();
    }
    value = units.join('') + '…';
  }
  return `<text x="14" y="${y}" font-size="${size}" font-weight="${weight}" fill="${fill}">${escapeXml(value)}</text>`;
}

function design() {
  const theme = palette.querySelector(':checked').value;
  const { background, panel, gold, ink } = themes[theme];
  const [name, team, source] = fields.map(field => field.value.trim());
  const details = [team, source].filter(Boolean);
  const lines = name
    ? [[name, 4.25, 700, ink], ...details.map(value => [value, 2.32, 500, gold])]
    : details.map((value, index) => [value, index ? 2.55 : 3.55, index ? 500 : 700, index ? gold : ink]);
  const baselines = { 1: [10.35], 2: [8.1, 12.55], 3: [6.5, 10.35, 13.7] };
  const content = lines.length
    ? lines.map(([value, size, weight, color], index) => textLine(value, baselines[lines.length][index], size, weight, color)).join('')
    : `<path d="M15 10h55 M15 14h55" stroke="${gold}" stroke-width=".16" opacity=".5"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="75mm" height="18mm" viewBox="0 0 75 18" role="img" aria-label="簽名球收藏標籤預覽" xml:lang="zh-Hant-TW">
<defs><clipPath id="label-text"><rect x="13.5" y="1.4" width="59" height="15.2"/></clipPath></defs>
<rect width="75" height="18" fill="${background}"/>
<path d="M.8.8h11.4l1 1v14.4l-1 1H.8z" fill="${panel}"/>
<rect x=".6" y=".6" width="73.8" height="16.8" rx="1.3" fill="none" stroke="${gold}" stroke-width=".25"/>
<path d="M12.2 2.4v13.2" stroke="${gold}" stroke-width=".23" opacity=".6"/>
<g fill="none" stroke="${gold}" stroke-width=".28">
  <circle cx="6.5" cy="9" r="3.4"/>
  <path d="M4.2 6.5q2.4 2.5 0 5 M8.8 6.5q-2.4 2.5 0 5 M4.55 7.1l.9-.4 m-.45 1.5.9-.15 m-.9 1.85.9.15 m-1.35.65.9.4 M8.45 7.1l-.9-.4 m.45 1.5-.9-.15 m.9 1.85-.9.15 m1.35.65-.9.4"/>
</g>
<g clip-path="url(#label-text)" font-family="${font}">${content}</g>
</svg>`;
}

function render() {
  preview.innerHTML = design();
}

async function loadThemes() {
  if (!GAS_URL) return;
  try {
    const response = await fetch(GAS_URL, { credentials: 'omit', signal: AbortSignal.timeout(8000) });
    if (!response.ok) return;
    const settings = await response.json();
    if (!settings.ok || !Array.isArray(settings.themes)) return;
    for (const item of settings.themes) {
      const label = [...palette.querySelectorAll('b')].find(element => element.dataset.theme === item.id);
      if (label && typeof item.title === 'string' && item.title.trim()) label.textContent = item.title;
    }
    palette.dataset.source = 'sheets';
  } catch {
    // Local defaults stay available when Google Sheets cannot be reached.
  }
}

async function rasterize(svg) {
  const source = svg.replace('width="75mm" height="18mm"', 'width="1500" height="360"');
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = 1500;
    canvas.height = 360;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function download(blob, type) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `signature-label-75x18.${type}`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function exportLabel(event) {
  const button = event.currentTarget;
  const type = button.dataset.export;
  button.disabled = true;
  status.textContent = '';
  try {
    const svg = design();
    let output;
    if (type === 'svg') {
      output = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    } else {
      const canvas = await rasterize(svg);
      output = type === 'png' ? await makePng(canvas) : await makePdf(canvas);
    }
    download(output, type);
    status.textContent = `${type.toUpperCase()} 已產生。`;
  } catch (error) {
    console.error(error);
    status.textContent = '匯出失敗，請重新下載。';
  } finally {
    button.disabled = false;
  }
}

fields.forEach(field => field.addEventListener('input', render));
palette.addEventListener('change', render);
document.querySelectorAll('[data-export]').forEach(button => button.addEventListener('click', exportLabel));
render();
void loadThemes();
