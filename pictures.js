import { analyse, bounds, cut, DEFAULT_STRENGTH } from './cutout.js?v=1.8.0';
import { newId, readAll, remove, save } from './store.js?v=1.8.0';

const el = id => document.getElementById(id);
const WORK_SIZE = 1000;
const IMAGE_SIZE = 600;
const NAME_LENGTH = 40;
const isImage = value => typeof value === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value);

function newCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
}

async function drawFile(file, limit) {
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
    const canvas = newCanvas(bitmap.width * ratio, bitmap.height * ratio);
    canvas.getContext('2d', { willReadFrequently: true }).drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    bitmap.close();
  }
}

const pixelsOf = canvas => canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);

function toCanvas(result) {
  const canvas = newCanvas(result.width, result.height);
  const context = canvas.getContext('2d');
  const image = context.createImageData(result.width, result.height);
  image.data.set(result.data);
  context.putImageData(image, 0, 0);
  return canvas;
}

// 標籤用的圖：只留有內容的範圍，縮到標籤最大尺寸也夠清楚的大小。
function toImage(canvas, box) {
  const { x, y, width, height } = box || { x: 0, y: 0, width: canvas.width, height: canvas.height };
  const ratio = Math.min(1, IMAGE_SIZE / Math.max(width, height));
  const output = newCanvas(width * ratio, height * ratio);
  output.getContext('2d').drawImage(canvas, x, y, width, height, 0, 0, output.width, output.height);
  return output.toDataURL('image/png');
}

function build(source, analysis, { mode, strength, inside }) {
  if (mode === 'cut') {
    const result = cut(analysis, { strength, inside });
    const box = bounds(result);
    if (box) return { image: toImage(toCanvas(result), box), removed: result.removed };
  }
  return { image: toImage(source, analysis.kind === 'clear' ? bounds(analysis) : null), removed: 0 };
}

export function setupPictures({ use }) {
  const list = el('picture-list');
  const message = el('picture-message');
  const dialog = el('cut-dialog');
  const strength = el('cut-strength');
  const inside = el('cut-inside');
  const watchers = [];
  let records = [];
  let work = null;
  let drawing = 0;

  const get = id => records.find(record => record.id === id);
  const sorted = () => [...records].sort((a, b) => b.at - a.at);

  function tell(record) {
    drawList();
    watchers.forEach(watcher => watcher(record));
  }

  function describe(record) {
    if (record.mode === 'cut') return '已自動去背，並存進我的圖庫。';
    if (record.kind === 'clear') return '這張原本就是透明背景，已存進我的圖庫。';
    return record.kind === 'busy'
      ? '這張的背景比較複雜，先保留原圖。可按「調整去背」試試看。'
      : '目前使用原圖，可按「調整去背」改用去背圖。';
  }

  async function keep(record) {
    records = [...records.filter(item => item.id !== record.id), record];
    message.textContent = '';
    try {
      await save('pictures', record);
    } catch (error) {
      console.error(error);
      message.textContent = `「${record.name}」這次可以用，但瀏覽器沒有空間或不允許儲存，關閉頁面後會消失。`;
    }
    tell(record);
    return record;
  }

  async function add(file) {
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 3_000_000) {
      throw new Error('請使用 3 MB 以下的 PNG、JPG 或 WebP。');
    }
    let source;
    try {
      source = await drawFile(file, WORK_SIZE);
    } catch {
      throw new Error('無法開啟這張圖片。');
    }
    const analysis = analyse(pixelsOf(source));
    // 原圖一起留著，之後才能重新調整。照片存成 JPG 比較省空間。
    let original = source.toDataURL('image/png');
    if (original.length > 800_000 && analysis.kind !== 'clear') original = source.toDataURL('image/jpeg', .92);
    const same = records.find(record => record.original === original);
    if (same) return keep({ ...same, at: Date.now() });

    const settings = { mode: analysis.kind === 'plain' ? 'cut' : 'original', strength: DEFAULT_STRENGTH, inside: false };
    let output = build(source, analysis, settings);
    // 幾乎沒去掉或幾乎去光，代表背景判斷錯了，保留原圖。
    if (settings.mode === 'cut' && (output.removed < .005 || output.removed > .985)) {
      settings.mode = 'original';
      output = build(source, analysis, settings);
    }
    const name = (file.name || '').replace(/\.[^.]+$/, '').trim().slice(0, NAME_LENGTH) || '未命名圖片';
    return keep({ id: newId(), at: Date.now(), name, kind: analysis.kind, original, ...settings, image: output.image });
  }

  function button(label, action) {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = 'batch-small';
    element.textContent = label;
    element.addEventListener('click', action);
    return element;
  }

  function picture(src, alt) {
    const image = document.createElement('img');
    image.className = 'checker';
    image.alt = alt;
    image.src = src;
    return image;
  }

  function saveFile({ image, name }) {
    const anchor = document.createElement('a');
    anchor.href = image;
    anchor.download = `${name.replace(/[\\/:*?"<>|]/g, '_')}.png`;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
  }

  function drawList() {
    el('picture-count').textContent = records.length ? `（${records.length} 張）` : '';
    list.replaceChildren();
    if (!records.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = '還沒有圖片。上傳後會自動出現在這裡，下次可直接使用。';
      list.append(empty);
    }
    for (const record of sorted()) {
      const card = document.createElement('article');
      card.className = 'picture-item';
      const name = document.createElement('input');
      name.value = record.name;
      name.maxLength = NAME_LENGTH;
      name.setAttribute('aria-label', '圖片名稱');
      name.addEventListener('change', () => {
        const text = name.value.trim();
        if (text) void keep({ ...get(record.id), name: text });
        else name.value = record.name;
      });
      const actions = document.createElement('div');
      actions.className = 'batch-actions';
      actions.append(
        button('放中間', () => choose('center', record)),
        button('放左側', () => choose('left', record)),
        button('調整去背', () => adjust(record.id)),
        button('下載 PNG', () => saveFile(record)),
        button('刪除', () => erase(record))
      );
      card.append(picture(record.image, `${record.name}的縮圖`), name, actions);
      list.append(card);
    }
  }

  function choose(place, record) {
    use[place](record);
    message.textContent = `「${record.name}」已放到標籤${place === 'center' ? '中間' : '左側'}。`;
  }

  async function erase(record) {
    if (!confirm(`確定從圖庫刪除「${record.name}」嗎？`)) return;
    try {
      await remove('pictures', record.id);
    } catch (error) {
      console.error(error);
    }
    records = records.filter(item => item.id !== record.id);
    tell();
    message.textContent = `已刪除「${record.name}」，做好的標籤不受影響。`;
  }

  // 上傳欄位下方的現況：原圖、去背後，以及調整入口。
  function showCurrent(box, image, id, clear) {
    box.replaceChildren();
    box.hidden = !image;
    if (!image) return;
    const record = get(id);
    const row = document.createElement('div');
    row.className = 'picture-pair';
    const frame = (src, text) => {
      const figure = document.createElement('figure');
      const caption = document.createElement('figcaption');
      caption.textContent = text;
      figure.append(picture(src, text), caption);
      return figure;
    };
    if (record?.mode === 'cut') row.append(frame(record.original, '原圖'), frame(image, '去背後'));
    else row.append(frame(image, '使用中的圖'));
    const actions = document.createElement('div');
    actions.className = 'batch-actions';
    if (record) actions.append(button('調整去背', () => adjust(record.id)));
    actions.append(button('不用這張', clear));
    box.append(row);
    if (record) {
      const text = document.createElement('p');
      text.className = 'hint';
      text.textContent = describe(record);
      box.append(text);
    }
    box.append(actions);
  }

  const settings = () => ({
    mode: dialog.querySelector('[name=cut-mode]:checked').value,
    strength: Number(strength.value),
    inside: inside.checked
  });

  function drawWork() {
    if (!work) return;
    const now = settings();
    strength.disabled = inside.disabled = now.mode !== 'cut';
    el('cut-value').textContent = now.strength;
    work.output = build(work.source, work.analysis, now).image;
    el('cut-after').src = work.output;
  }

  function queueWork() {
    cancelAnimationFrame(drawing);
    drawing = requestAnimationFrame(drawWork);
  }

  async function adjust(id) {
    const record = get(id);
    if (!record) return;
    const source = await drawFile(await (await fetch(record.original)).blob(), WORK_SIZE);
    work = { id, source, analysis: analyse(pixelsOf(source)) };
    el('cut-title').textContent = `調整「${record.name}」`;
    el('cut-before').src = record.original;
    for (const input of dialog.querySelectorAll('[name=cut-mode]')) input.checked = input.value === record.mode;
    strength.value = record.strength;
    inside.checked = record.inside;
    drawWork();
    dialog.showModal();
  }

  dialog.addEventListener('input', queueWork);
  dialog.addEventListener('close', () => { work = null; });
  el('cut-cancel').addEventListener('click', () => dialog.close());
  el('cut-reset').addEventListener('click', () => {
    dialog.querySelector('[value=cut]').checked = true;
    strength.value = DEFAULT_STRENGTH;
    inside.checked = false;
    drawWork();
  });
  el('cut-apply').addEventListener('click', () => {
    cancelAnimationFrame(drawing);
    drawWork();
    const record = { ...get(work.id), ...settings(), image: work.output };
    dialog.close();
    void keep(record);
  });

  // 匯入備份：同一張不重複加入，格式不對的略過。
  async function merge(incoming) {
    let added = 0;
    for (const item of incoming.slice(0, 500)) {
      if (!item || !isImage(item.original) || !isImage(item.image)) continue;
      if (records.some(record => record.id === item.id || record.original === item.original)) continue;
      await keep({
        id: newId(), at: Number(item.at) || Date.now(),
        name: String(item.name || '未命名圖片').slice(0, NAME_LENGTH),
        kind: ['plain', 'clear', 'busy'].includes(item.kind) ? item.kind : 'plain',
        original: item.original, mode: item.mode === 'cut' ? 'cut' : 'original',
        strength: Math.max(0, Math.min(100, Number(item.strength) || 0)),
        inside: Boolean(item.inside), image: item.image
      });
      added++;
    }
    return added;
  }

  drawList();
  readAll('pictures').then(saved => {
    const now = new Set(records.map(record => record.id));
    records = [...saved.filter(record => !now.has(record.id)), ...records];
    tell();
    if (saved.length) el('uploads').open = true;
  }).catch(error => {
    console.error(error);
    message.textContent = '這個瀏覽器不允許儲存，圖片只會保留到關閉頁面。';
  });

  return { add, adjust, describe, get, list: sorted, merge, showCurrent, watch: watcher => watchers.push(watcher) };
}
