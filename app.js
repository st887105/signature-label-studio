import { setupBatch } from './batch.js?v=1.10.0';
import { setupCheer } from './cheer.js?v=1.10.0';
import { GAS_URL } from './config.js?v=1.9.1';
import { makePdf, makePng } from './exports.js?v=1.7.0';
import { setupHistory } from './history.js?v=1.9.0';
import { makeLabel } from './label.js?v=1.9.0';
import { setupPictures } from './pictures.js?v=1.10.0';
import { describe, getSize, pixelSvg, pixels, sizes, sizeSvg } from './sizes.js?v=1.7.0';
import { teams, brands } from './catalog.js?v=1.10.0';

// 相機、截圖與通訊軟體自動取的檔名。
const CAMERA_NAME = /^(未命名圖片$|img[_\-\d]|dsc[_\-\d]|pxl_|image|screenshot|螢幕|截圖|line_|messenger|[\d\s_\-.()]+$)/i;
const fields = ['name', 'team', 'source', 'cheer', 'year'].map(id => document.getElementById(id));
const preview = document.getElementById('preview');
const status = document.getElementById('status');
const palette = document.querySelector('.themes');
const sizePicker = document.querySelector('.sizes');
for (const { id, label, width, height } of sizes) {
  const option = document.createElement('label');
  option.className = 'option';
  option.innerHTML = `<input type="radio" name="size" value="${id}"${id === 'm' ? ' checked' : ''}><span><i class="size-bar" style="width:${width * .32}px;height:${height * .32}px"></i><b>${label}</b><small>${width} × ${height}</small></span>`;
  sizePicker.append(option);
}
const [nameField, teamField, sourceField, cheerField, yearField] = fields;
const pictures = setupPictures({ use: { center: record => teamImages.use(record), left: record => brandImages.use(record) } });
const teamImages = setupImageChoice('team', 'logo', teams, teamField, undefined, '隊徽');
const brandImages = setupImageChoice('brand', 'brand-logo', brands, sourceField, '一日店長', '商家／活動');
let pendingImages = 0;
const cheerChoice = setupCheer({ field: cheerField, teamChoice: teamImages, pictures, onChange: render, onLoading: step => { pendingImages += step; } });

// 目前編輯器的完整狀態。紀錄存的就是這份，圖庫圖片只存代號，自訂圖檔存圖片本身。
function readState() {
  const team = teamImages.state();
  const brand = brandImages.state();
  return {
    name: nameField.value.trim(),
    team: teamField.value.trim(),
    source: sourceField.value.trim(),
    cheer: cheerField.value.trim(),
    year: yearField.value.trim(),
    teamPreset: team.preset,
    teamCustom: team.custom,
    brandPreset: brand.preset,
    brandCustom: brand.custom,
    ...cheerChoice.state(),
    theme: palette.querySelector(':checked').value,
    size: sizePicker.querySelector(':checked').value
  };
}

function labelData(state, teamImage, brandImage) {
  const { name, team, source, cheer, year, theme, badge, cheerLogo } = state;
  return {
    name, team, source, cheer, year, theme,
    logo: badge === 'cheer' ? '' : teamImage,
    cheerLogo: badge === 'team' ? '' : cheerLogo,
    brandLogo: brandImage,
    brandId: !state.brandCustom && brandImage ? state.brandPreset : ''
  };
}

const currentData = () => labelData(readState(), teamImages.image(), brandImages.image());

async function drawState(state) {
  const [teamImage, brandImage] = await Promise.all([
    state.teamCustom || (state.teamPreset && presetData(state.teamPreset)),
    state.brandCustom || (state.brandPreset && presetData(state.brandPreset))
  ]);
  return makeLabel(labelData(state, teamImage, brandImage));
}

function restoreState(state) {
  nameField.value = state.name;
  teamField.value = state.team;
  sourceField.value = state.source;
  cheerField.value = state.cheer;
  yearField.value = state.year;
  for (const input of palette.querySelectorAll('input')) input.checked = input.value === state.theme;
  for (const input of sizePicker.querySelectorAll('input')) input.checked = input.value === getSize(state.size).id;
  teamImages.restore(state.teamPreset, state.teamCustom);
  brandImages.restore(state.brandPreset, state.brandCustom);
  cheerChoice.restore(state);
  showSize();
  render();
  status.textContent = '已載入這筆紀錄，可以繼續編輯。';
  document.querySelector('.workspace').scrollIntoView({ block: 'start' });
}

function setupImageChoice(key, inputId, catalog, field, defaultText, kind) {
  const menu = document.getElementById(`${key}-preset`);
  const input = document.getElementById(inputId);
  const link = document.getElementById(`${key}-link`);
  const groups = new Map();
  const entries = new Map();
  let presetImage = '';
  let customImage = '';
  let customId = '';
  const current = document.getElementById(`${inputId}-current`);
  const find = document.getElementById(`${key}-find`);
  const found = document.getElementById(`${key}-found`);
  const hidden = catalog.map(item => item.shared).filter(Boolean);
  let preset = '';
  let waiting = '';
  let drawn = '';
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

  // 從選單選的就直接用在標籤上，換掉原本上傳的圖。
  menu.addEventListener('change', () => {
    const value = menu.value;
    uploadRequest++;
    input.value = '';
    waiting = '';
    if (value && !entries.has(value)) return void chooseUploaded(value);
    preset = value;
    setCustom('');
    void choosePreset(true);
  });

  // 內建項目後面接著列出上傳的圖。名稱只當文字放進選項。
  function drawUploaded() {
    const all = pictures.options(kind, hidden);
    const note = pictures.state();
    const word = find.value.trim().toLowerCase();
    const using = waiting || (customImage && pictures.keyOf(customImage, customId));
    const shown = word ? all.filter(item => item.key === using || item.name.toLowerCase().includes(word)) : all;
    find.hidden = all.length < 13 && !word;
    found.textContent = word ? `找到 ${all.filter(item => item.name.toLowerCase().includes(word)).length} 張，請打開上方選單選。` : '';
    const next = JSON.stringify([shown, note]);
    if (next !== drawn) {
      drawn = next;
      menu.querySelectorAll('[data-uploaded]').forEach(element => element.remove());
      const uploaded = new Map();
      for (const item of shown) {
        if (!uploaded.has(item.group)) {
          const group = document.createElement('optgroup');
          group.label = item.group;
          group.dataset.uploaded = '';
          uploaded.set(item.group, group);
          menu.append(group);
        }
        uploaded.get(item.group).append(new Option(item.name, item.key));
      }
      if (note) {
        const option = new Option(note, 'note');
        option.disabled = true;
        option.dataset.uploaded = '';
        menu.append(option);
      }
    }
    showChoice(using);
  }

  function showChoice(using = waiting || (customImage && pictures.keyOf(customImage, customId))) {
    menu.value = using || (customImage ? '' : preset);
    if (menu.selectedIndex < 0) menu.value = '';
  }

  function fill(text) {
    const next = text.slice(0, field.maxLength);
    if (!field.value.trim() || field.value === lastDefault) field.value = next;
    lastDefault = next;
  }

  async function chooseUploaded(value) {
    const request = uploadRequest;
    const name = menu.selectedOptions[0].text;
    presetRequest++;
    presetImage = '';
    preset = '';
    link.hidden = true;
    waiting = value;
    setCustom('');
    // 相機或截圖的檔名不帶進標籤文字。
    fill(CAMERA_NAME.test(name) ? '' : name);
    status.textContent = '圖片載入中，請稍候。';
    render();
    pendingImages++;
    try {
      const record = await pictures.take(value);
      if (request !== uploadRequest) return;
      waiting = '';
      setCustom(record.image, record.id);
      status.textContent = '';
      render();
    } catch (error) {
      if (request !== uploadRequest) return;
      waiting = '';
      showChoice();
      status.textContent = error.message;
    } finally {
      pendingImages--;
    }
  }

  find.addEventListener('input', drawUploaded);

  async function choosePreset(fillText) {
    const request = ++presetRequest;
    const entry = entries.get(preset);
    link.hidden = !entry?.source;
    if (entry?.source) link.href = entry.source;
    presetImage = '';
    const nextDefault = entry ? (entry.text ?? defaultText ?? entry.label) : '';
    if (fillText) fill(nextDefault);
    else lastDefault = nextDefault;
    status.textContent = '';
    render();
    if (!entry) return;
    pendingImages++;
    try {
      const data = await presetData(entry.id);
      if (request !== presetRequest) return;
      presetImage = data;
      render();
    } catch {
      if (request === presetRequest) status.textContent = '無法載入圖庫圖片，請重選或上傳圖檔。';
    } finally {
      pendingImages--;
    }
  }

  input.addEventListener('change', async () => {
    const request = ++uploadRequest;
    const file = input.files[0];
    waiting = '';
    setCustom('');
    status.textContent = '';
    render();
    if (!file) return;
    pendingImages++;
    current.hidden = false;
    current.textContent = '圖片去背中，請稍候。';
    try {
      const record = await pictures.add(file, kind);
      if (request !== uploadRequest) return;
      setCustom(record.image, record.id);
      render();
    } catch (error) {
      if (request !== uploadRequest) return;
      input.value = '';
      current.textContent = error.message;
      status.textContent = error.message;
    } finally {
      pendingImages--;
    }
  });

  function setCustom(image, id = '') {
    customImage = image;
    customId = id;
    pictures.showCurrent(current, image, id, () => {
      uploadRequest++;
      input.value = '';
      setCustom('');
      render();
    });
    showChoice();
  }

  // 調整去背後，正在編輯的標籤同步換圖；改名與刪除只更新說明。
  pictures.watch(record => {
    if (customImage) {
      if (record && record.id === customId) {
        customImage = record.image;
        render();
      }
      setCustom(customImage, pictures.get(customId) ? customId : '');
    }
    drawUploaded();
  });
  drawUploaded();

  return {
    image: () => customImage || presetImage,
    state: () => ({ preset, custom: customImage }),
    select(id) {
      preset = id;
      showChoice();
      void choosePreset(true);
    },
    use(record) {
      uploadRequest++;
      waiting = '';
      input.value = '';
      setCustom(record.image, record.id);
      status.textContent = '';
      render();
    },
    restore(id, custom) {
      uploadRequest++;
      input.value = '';
      waiting = '';
      preset = entries.has(id) ? id : '';
      setCustom(custom, pictures.list().find(record => record.image === custom)?.id);
      void choosePreset(false);
    },
    clear() {
      uploadRequest++;
      waiting = '';
      input.value = '';
      setCustom('');
    }
  };
}

const presets = new Map();

// 圖庫圖片只載入一次，編輯器與紀錄預覽共用。失敗不留快取，下次會重試。
function presetData(id) {
  if (!presets.has(id)) {
    const loading = (async () => {
      const response = await fetch(`assets/${id}.webp?v=1.3.2`, { signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error('Image unavailable');
      return imageData(await response.blob());
    })();
    loading.catch(() => presets.delete(id));
    presets.set(id, loading);
  }
  return presets.get(id);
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
  preview.innerHTML = makeLabel(currentData());
}

function showSize() {
  const size = getSize(sizePicker.querySelector(':checked').value);
  document.getElementById('size-caption').textContent = `${size.width} × ${size.height} mm`;
  document.getElementById('size-detail').textContent = `${size.label}：${describe(size)}。`
    + (size.id === 'xs' ? '列印後隊名與應援團名會很小，建議先試印。' : '');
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

async function rasterize(svg, size) {
  const { width, height } = pixels(size);
  const source = pixelSvg(svg, size);
  const url = URL.createObjectURL(new Blob([source], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    canvas.getContext('2d').drawImage(image, 0, 0, width, height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function download(blob, type, size) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `signature-label-${size.width}x${size.height}.${type}`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

async function exportState(state, type, button) {
  const size = getSize(state.size);
  button.disabled = true;
  status.textContent = '';
  try {
    const svg = await drawState(state);
    let output;
    if (type === 'svg') {
      output = new Blob([sizeSvg(svg, size)], { type: 'image/svg+xml;charset=utf-8' });
    } else {
      const canvas = await rasterize(svg, size);
      output = type === 'png' ? await makePng(canvas) : await makePdf(canvas, size);
    }
    download(output, type, size);
    status.textContent = `${type.toUpperCase()} 已產生（${size.label} ${size.width} × ${size.height} mm）。`;
    return true;
  } catch (error) {
    console.error(error);
    status.textContent = '匯出失敗，請重新下載。';
    return false;
  } finally {
    button.disabled = false;
  }
}

async function exportLabel(event) {
  const button = event.currentTarget;
  const type = button.dataset.export;
  if (pendingImages) {
    status.textContent = '圖片載入中，請稍候再下載。';
    return;
  }
  const state = readState();
  if (await exportState(state, type, button)) await remember(state, type);
}

fields.forEach(field => field.addEventListener('input', render));
palette.addEventListener('change', render);
sizePicker.addEventListener('change', showSize);
document.getElementById('clear-images').addEventListener('click', () => {
  teamImages.clear();
  brandImages.clear();
  status.textContent = '';
  render();
});
document.querySelectorAll('[data-export]').forEach(button => button.addEventListener('click', exportLabel));
setupBatch(currentData, pictures, () => pendingImages > 0);
const remember = setupHistory({ draw: drawState, restore: restoreState, download: exportState });
showSize();
render();
void loadThemes();
