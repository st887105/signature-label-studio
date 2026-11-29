import { GAS_URL } from './config.js?v=1.1.0';
import { makePdf, makePng } from './exports.js?v=1.1.0';
import { makeLabel } from './label.js?v=1.1.0';

const fields = ['name', 'team', 'source'].map(id => document.getElementById(id));
const preview = document.getElementById('preview');
const status = document.getElementById('status');
const palette = document.querySelector('.themes');
const logoInput = document.getElementById('logo');
let logo = '';
let logoSelection = 0;

function design() {
  const [name, team, source] = fields.map(field => field.value.trim());
  return makeLabel({ name, team, source, logo, theme: palette.querySelector(':checked').value });
}

async function loadLogo() {
  const selection = ++logoSelection;
  const file = logoInput.files[0];
  logo = '';
  status.textContent = '';
  render();
  if (!file) return;
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 3_000_000) {
    logoInput.value = '';
    status.textContent = '請使用 3 MB 以下的 PNG、JPG 或 WebP。';
    return;
  }
  try {
    const bitmap = await createImageBitmap(file);
    try {
      if (selection !== logoSelection) return;
      const ratio = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
      canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
      canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      logo = canvas.toDataURL('image/png');
      render();
    } finally {
      bitmap.close();
    }
  } catch {
    if (selection !== logoSelection) return;
    logoInput.value = '';
    status.textContent = '無法開啟隊徽圖片。';
  }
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
logoInput.addEventListener('change', loadLogo);
document.querySelectorAll('[data-export]').forEach(button => button.addEventListener('click', exportLabel));
render();
void loadThemes();
