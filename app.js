import { setupBatch } from './batch.js?v=1.5.0';
import { GAS_URL } from './config.js?v=1.5.0';
import { makePdf, makePng } from './exports.js?v=1.5.0';
import { makeLabel } from './label.js?v=1.5.0';
import { teams, brands } from './catalog.js?v=1.3.2';

const fields = ['name', 'team', 'source', 'cheer', 'year'].map(id => document.getElementById(id));
const preview = document.getElementById('preview');
const status = document.getElementById('status');
const palette = document.querySelector('.themes');
const [nameField, teamField, sourceField, cheerField, yearField] = fields;
const teamImages = setupImageChoice('team', 'logo', teams, teamField);
const brandImages = setupImageChoice('brand', 'brand-logo', brands, sourceField, '一日店長');
let pendingImages = 0;

function design() {
  return makeLabel({
    name: nameField.value.trim(),
    team: teamField.value.trim(),
    source: sourceField.value.trim(),
    cheer: cheerField.value.trim(),
    year: yearField.value.trim(),
    logo: teamImages.image(),
    brandLogo: brandImages.image(),
    brandId: brandImages.presetId(),
    theme: palette.querySelector(':checked').value
  });
}

function setupImageChoice(key, inputId, catalog, field, defaultText) {
  const menu = document.getElementById(`${key}-preset`);
  const input = document.getElementById(inputId);
  const link = document.getElementById(`${key}-link`);
  const groups = new Map();
  const entries = new Map();
  let presetImage = '';
  let customImage = '';
  let presetRequest = 0;
  let uploadRequest = 0;
  let lastDefault = '';

  for (const item of catalog) {
    if (!groups.has(item.group)) {
      const group = document.createElement('optgroup');
      group.label = item.group;
      groups.set(item.group, group);
      menu.append(group);
    }
    const option = new Option(item.label, item.id);
    groups.get(item.group).append(option);
    entries.set(item.id, item);
  }

  menu.addEventListener('change', async () => {
    const request = ++presetRequest;
    const entry = entries.get(menu.value);
    link.hidden = !entry;
    if (entry) link.href = entry.source;
    presetImage = '';
    const nextDefault = entry ? (defaultText ?? entry.text ?? entry.label) : '';
    if (!field.value.trim() || field.value === lastDefault) field.value = nextDefault;
    lastDefault = nextDefault;
    status.textContent = '';
    render();
    if (!entry) return;
    pendingImages++;
    try {
      const response = await fetch(`assets/${entry.id}.webp?v=1.3.2`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Image unavailable');
      const data = await imageData(await response.blob());
      if (request !== presetRequest) return;
      presetImage = data;
      render();
    } catch {
      if (request === presetRequest) status.textContent = '無法載入圖庫圖片，請重選或上傳圖檔。';
    } finally {
      pendingImages--;
    }
  });

  input.addEventListener('change', async () => {
    const request = ++uploadRequest;
    const file = input.files[0];
    customImage = '';
    status.textContent = '';
    render();
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 3_000_000) {
      input.value = '';
      status.textContent = '請使用 3 MB 以下的 PNG、JPG 或 WebP。';
      return;
    }
    pendingImages++;
    try {
      const data = await imageData(file);
      if (request !== uploadRequest) return;
      customImage = data;
      render();
    } catch {
      if (request !== uploadRequest) return;
      input.value = '';
      status.textContent = '無法開啟這張圖片。';
    } finally {
      pendingImages--;
    }
  });

  return {
    image: () => customImage || presetImage,
    presetId: () => !customImage && presetImage ? menu.value : '',
    clear() {
      uploadRequest++;
      input.value = '';
      customImage = '';
    }
  };
}

async function imageData(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    bitmap.close();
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
  if (pendingImages) {
    status.textContent = '圖片載入中，請稍候再下載。';
    return;
  }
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
document.getElementById('clear-images').addEventListener('click', () => {
  teamImages.clear();
  brandImages.clear();
  status.textContent = '';
  render();
});
document.querySelectorAll('[data-export]').forEach(button => button.addEventListener('click', exportLabel));
setupBatch(() => ({
  name: nameField.value.trim(),
  team: teamField.value.trim(),
  cheer: cheerField.value.trim(),
  source: sourceField.value.trim(),
  year: yearField.value.trim(),
  logo: teamImages.image(),
  brandLogo: brandImages.image(),
  brandId: brandImages.presetId(),
  theme: palette.querySelector(':checked').value
}));
render();
void loadThemes();
