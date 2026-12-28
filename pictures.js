import { analyse, bounds, cut, DEFAULT_STRENGTH } from './cutout.js?v=1.8.0';
import { ADMIN_URL } from './config.js?v=1.9.1';
import { setupShared } from './shared.js?v=1.11.0';
import { newId, readAll, remove, save } from './store.js?v=1.11.0';

const el = id => document.getElementById(id);
const WORK_SIZE = 1000;
const IMAGE_SIZE = 600;
const NAME_LENGTH = 40;
const KINDS = ['隊徽', '商家／活動', '應援團'];
// 像檔名的名稱（相機、截圖、logo3、含底線或副檔名）只列在選單，不帶進標籤文字。
const FILE_NAME = /_|\.(svg|png|jpe?g|webp|gif|heic|pdf|psd|ai)$|^未命名圖片$|^(img|dsc|pxl|image|logo|upload|download|screenshot|螢幕|截圖|line|messenger)[\s\-\d]*$|^[\d\s\-.()]+$/i;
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
  const shared = setupShared();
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

  const unsaved = new Set();
  // 已放進共用圖庫。清單讀到之後，管理者刪掉的就不算。
  const isShared = record => Boolean(record?.shared) && (!shared.isLoaded() || shared.has(record.shared.id));

  async function keep(record) {
    records = [...records.filter(item => item.id !== record.id), record];
    message.textContent = '';
    try {
      await save('pictures', record);
      unsaved.delete(record.id);
    } catch (error) {
      console.error(error);
      unsaved.add(record.id);
      message.textContent = `「${record.name}」這次可以用，但瀏覽器沒有空間或不允許儲存，關閉頁面後會消失。`;
    }
    tell(record);
    return record;
  }

  async function add(file, kind) {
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
    if (same) return share({ ...same, at: Date.now(), place: kind }, kind);

    const settings = { mode: analysis.kind === 'plain' ? 'cut' : 'original', strength: DEFAULT_STRENGTH, inside: false };
    let output = build(source, analysis, settings);
    // 幾乎沒去掉或幾乎去光，代表背景判斷錯了，保留原圖。
    if (settings.mode === 'cut' && (output.removed < .005 || output.removed > .985)) {
      settings.mode = 'original';
      output = build(source, analysis, settings);
    }
    const name = (file.name || '').replace(/\.[^.]+$/, '').trim().slice(0, NAME_LENGTH) || '未命名圖片';
    return share({ id: newId(), at: Date.now(), name, kind: analysis.kind, place: kind, original, ...settings, image: output.image }, kind);
  }

  // 圖先存在這台裝置就能用，共用上傳在背景進行，失敗時可再按一次。
  async function share(record, use) {
    // 管理者刪過的圖重新上傳時，當成一張新的。
    const { shared: link, ...fresh } = record;
    const saved = await keep(isShared(record) ? record : fresh);
    if (shared.enabled && shared.share.get() && !saved.shared) void publish(saved.id, use);
    return saved;
  }

  async function publish(id, use = get(id).place) {
    const record = get(id);
    // 這台裝置存不下時，共用上傳的訊息不能蓋掉提醒。
    const lost = () => unsaved.has(id) ? '這台裝置沒有空間，關閉頁面後就不會留在這台裝置。' : '';
    message.textContent = `「${record.name}」正在放進共用圖庫。${lost()}`;
    try {
      const link = await shared.publish({ name: record.name, kind: use, image: record.image });
      if (!get(id)) return;
      await keep({ ...get(id), shared: link });
      message.textContent = `「${record.name}」已放進共用圖庫，換裝置打開網站也找得到。${lost()}`;
      if (get(id).image !== record.image || get(id).name !== record.name) await refreshShared(id);
      await loadShared();
    } catch (error) {
      message.textContent = unsaved.has(id) ? `「${record.name}」沒有放進共用圖庫：${error.message}${lost()}` : `「${record.name}」已存在這台裝置，但沒有放進共用圖庫：${error.message}`;
      drawList();
    }
  }

  // 自己上傳的圖改名或調整去背後，共用圖庫的同一張一起更新。
  async function refreshShared(id) {
    const record = get(id);
    if (!record?.shared?.key || !isShared(record)) return;
    try {
      await keep({ ...get(id), shared: await shared.update(record.shared, record) });
      message.textContent = `共用圖庫的「${record.name}」也更新了。`;
      await loadShared();
    } catch (error) {
      message.textContent = `這台裝置已更新，共用圖庫沒有更新：${error.message}`;
    }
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
        if (text) void keep({ ...get(record.id), name: text }).then(() => refreshShared(record.id));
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
      if (shared.enabled) {
        if (isShared(record)) card.append(note('已放進共用圖庫'));
        else actions.append(button('放進共用圖庫', () => publish(record.id)));
      }
      card.prepend(picture(record.image, `${record.name}的縮圖`), name);
      card.append(actions);
      list.append(card);
    }
  }

  function note(text) {
    const element = document.createElement('p');
    element.className = 'hint';
    element.textContent = text;
    return element;
  }

  const sharedList = el('shared-list');
  const sharedMessage = el('shared-message');
  let shown = 12;

  function drawShared() {
    const word = el('shared-find').value.trim().toLowerCase();
    const items = shared.list().filter(item => `${item.name} ${item.kind}`.toLowerCase().includes(word));
    el('shared-find').hidden = shared.list().length < 7;
    sharedList.replaceChildren();
    if (!items.length && shared.isLoaded()) sharedList.append(note(shared.list().length ? '找不到這個名稱。' : '還沒有共用的圖片，上傳第一張試試看。'));
    for (const item of items.slice(0, shown)) {
      const card = document.createElement('article');
      card.className = 'picture-item';
      const image = document.createElement('img');
      image.className = 'checker';
      image.alt = `${item.name}的縮圖`;
      image.dataset.id = item.id;
      if (shared.image(item)) image.src = shared.image(item);
      const title = document.createElement('strong');
      title.textContent = item.name;
      const actions = document.createElement('div');
      actions.className = 'batch-actions';
      const take = work => async () => {
        try {
          await shared.images([item]);
          const picked = shared.image(item);
          if (!picked) throw new Error('這張圖可能剛被管理者刪除，請重新整理清單。');
          work({ id: '', name: item.name, image: picked });
        } catch (error) {
          sharedMessage.textContent = error.message;
        }
      };
      actions.append(
        button('放中間', take(record => choose('center', record))),
        button('放左側', take(record => choose('left', record))),
        button('下載 PNG', take(saveFile))
      );
      card.append(image, title, note(item.kind), actions);
      sharedList.append(card);
    }
    el('shared-more').hidden = items.length <= shown;
    void fillShared(items.slice(0, shown));
  }

  async function fillShared(items) {
    try {
      for (let i = 0; i < items.length; i += 6) {
        await shared.images(items.slice(i, i + 6));
        for (const image of sharedList.querySelectorAll('img:not([src])')) {
          const item = items.find(entry => entry.id === image.dataset.id);
          if (item && shared.image(item)) image.src = shared.image(item);
        }
      }
    } catch (error) {
      sharedMessage.textContent = `縮圖沒有載入完：${error.message}`;
    }
  }

  let loadedAt = 0;
  let failed = false;

  async function loadShared() {
    loadedAt = Date.now();
    failed = false;
    try {
      await shared.load();
      sharedMessage.textContent = shared.isOpen() ? '' : '管理者目前暫停共用上傳，已經有的圖仍可使用。';
    } catch (error) {
      failed = true;
      sharedMessage.textContent = `${error.message}這台裝置的圖庫照常可用。`;
    }
    // 先在背景載入最新 6 張，從選單選的時候不用等。
    shared.images(shared.list().slice(0, 6)).catch(error => console.error(error));
    // 圖庫收合時不下載縮圖。
    if (el('uploads').open) drawShared();
    tell();
  }

  function choose(place, record) {
    use[place](record);
    (record.id ? message : sharedMessage).textContent = `「${record.name}」已放到標籤${place === 'center' ? '中間' : '左側'}。`;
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
    message.textContent = `已從這台裝置刪除「${record.name}」，做好的標籤不受影響。${isShared(record) ? '共用圖庫的那張仍在，由管理者刪除。' : ''}`;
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
    void keep(record).then(() => refreshShared(record.id));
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
        place: KINDS.includes(item.place) ? item.place : '',
        original: item.original, mode: item.mode === 'cut' ? 'cut' : 'original',
        strength: Math.max(0, Math.min(100, Number(item.strength) || 0)),
        inside: Boolean(item.inside), image: item.image
      });
      added++;
    }
    return added;
  }

  el('shared').hidden = !shared.enabled;
  el('open-shared').hidden = !shared.enabled;
  if (shared.enabled) {
    el('open-shared').addEventListener('click', () => {
      el('uploads').open = true;
      requestAnimationFrame(() => el('shared-title').scrollIntoView({ block: 'start', behavior: 'smooth' }));
    });
    el('share-upload').checked = shared.share.get();
    el('share-upload').addEventListener('change', event => shared.share.set(event.target.checked));
    el('nickname').value = shared.nickname.get();
    el('nickname').addEventListener('change', event => shared.nickname.set(event.target.value));
    el('shared-find').addEventListener('input', () => { shown = 12; drawShared(); });
    el('shared-more').addEventListener('click', () => { shown += 12; drawShared(); });
    el('shared-refresh').addEventListener('click', () => {
      sharedMessage.textContent = '讀取中，請稍候。';
      void loadShared();
    });
    el('admin-link').hidden = !ADMIN_URL;
    if (ADMIN_URL) el('admin-link').href = ADMIN_URL;
    el('uploads').addEventListener('toggle', () => {
      if (el('uploads').open) drawShared();
    });
    // 上方選單要列出大家上傳的圖，所以開啟網站就在背景讀清單。離開一陣子再回來也重讀一次。
    sharedMessage.textContent = '讀取中，請稍候。';
    void loadShared();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && Date.now() - loadedAt > 60000) void loadShared();
    });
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

  // 選單裡的上傳圖：共用圖庫的在前（同用途優先），只存在這台裝置的在後。代號開頭分辨來源。
  function options(kind, hidden = []) {
    const row = (item, key, group) => ({ key, name: item.name, text: FILE_NAME.test(item.name) ? '' : item.name, group });
    const live = shared.enabled ? shared.list().filter(item => !hidden.includes(item.id)) : [];
    // 已共用的只列共用那張；清單還沒讀到時，先列這台裝置存的。
    const local = sorted().filter(record => !record.shared || (!shared.isLoaded() && !hidden.includes(record.shared.id)));
    return [
      ...live.filter(item => item.kind === kind).map(item => row(item, `shared:${item.id}`, `上傳的${kind}圖`)),
      ...live.filter(item => item.kind !== kind).map(item => row(item, `shared:${item.id}`, '其他上傳的圖')),
      ...local.map(record => row(record, `local:${record.id}`, '只在這台裝置的圖'))
    ];
  }

  const itemOf = key => shared.list().find(item => `shared:${item.id}` === key);

  async function take(key) {
    if (key.startsWith('local:')) {
      const record = get(key.slice(6));
      if (!record) throw new Error('這台裝置已經沒有這張圖。');
      return record;
    }
    const item = itemOf(key);
    if (item) await shared.images([item]);
    const image = item && shared.image(item);
    if (!image) throw new Error('這張圖沒有載入，可能剛被管理者刪除，請再選一次。');
    // 自己上傳的那張可以繼續調整去背。
    const own = records.find(record => record.shared?.id === item.id && record.image === image);
    return { id: own?.id || '', name: item.name, image };
  }

  // 標籤正在用的圖對應到選單的哪一項。
  function keyOf(image, id) {
    const record = get(id) || records.find(entry => entry.image === image);
    if (record) return record.shared && shared.isLoaded() ? `shared:${record.shared.id}` : `local:${record.id}`;
    const item = shared.list().find(entry => shared.image(entry) === image);
    return item ? `shared:${item.id}` : '';
  }

  return {
    add, adjust, describe, get, list: sorted, merge, showCurrent, options, take, keyOf,
    state: () => !shared.enabled || shared.isLoaded() ? '' : failed ? '上傳的圖暫時讀不到' : '上傳的圖讀取中',
    // 備份不含共用圖庫的更新金鑰。
    backup: () => sorted().map(({ shared: link, ...record }) => record),
    sharedList: () => shared.enabled ? shared.list() : [],
    async sharedImage(id) {
      const item = shared.list().find(entry => entry.id === id);
      if (item) await shared.images([item]);
      return item ? shared.image(item) : '';
    },
    watch: watcher => watchers.push(watcher)
  };
}
