import { SHARED_URL } from './config.js?v=1.9.1';
import { newId, readAll, remove, save } from './store.js?v=1.12.0';

const isImage = value => typeof value === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(value);
const BATCH = 6;
const memory = new Map();

function read(key) {
  try { return localStorage.getItem(key) || memory.get(key) || ''; } catch { return memory.get(key) || ''; }
}

function write(key, value) {
  memory.set(key, value);
  try { localStorage.setItem(key, value); } catch { /* 這次開啟期間仍記得 */ }
}

// 隨機代號，只用來分辨是哪一台裝置的瀏覽器上傳的，不含任何個人資料。
function device() {
  let id = read('signature-label-device');
  if (!id) write('signature-label-device', id = newId());
  return id;
}

async function ask(url, options) {
  let answer;
  try {
    const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(60000), ...options });
    answer = await response.json();
  } catch {
    throw new Error('共用圖庫暫時連不上。');
  }
  if (!answer?.ok) throw new Error(typeof answer?.message === 'string' ? answer.message : '共用圖庫暫時無法使用。');
  return answer;
}

// 共用圖庫的資料層：清單、圖片快取與上傳。畫面在 pictures.js。
export function setupShared() {
  const enabled = Boolean(SHARED_URL);
  const cache = new Map();
  let pictures = [];
  let open = true;
  let loaded = false;

  const send = body => ask(SHARED_URL, { method: 'POST', body: JSON.stringify({ ...body, device: device(), nickname: read('signature-label-nickname') }) });

  async function load() {
    if (!cache.size) {
      try { for (const item of await readAll('shared')) cache.set(item.id, item); } catch (error) { console.error(error); }
    }
    const answer = await ask(`${SHARED_URL}?action=list`);
    open = answer.open !== false;
    pictures = (Array.isArray(answer.pictures) ? answer.pictures : [])
      .filter(item => typeof item?.id === 'string' && /^P[0-9a-f]{16}$/.test(item.id))
      .map(item => ({ id: item.id, v: Number(item.v), name: String(item.name).slice(0, 40), kind: String(item.kind).slice(0, 10) }));
    loaded = true;
    // 管理者刪掉的圖，這台裝置的快取也一併清掉。
    for (const id of [...cache.keys()]) {
      if (pictures.some(item => item.id === id)) continue;
      cache.delete(id);
      remove('shared', id).catch(error => console.error(error));
    }
  }

  const has = id => pictures.some(item => item.id === id);
  const known = item => { const saved = cache.get(item.id); return saved?.v === item.v ? saved.image : ''; };

  // 一次最多 6 張，已經看過的直接用快取。
  async function images(items) {
    const missing = items.filter(item => !known(item));
    for (let i = 0; i < missing.length; i += BATCH) {
      const answer = await ask(`${SHARED_URL}?action=images&ids=${missing.slice(i, i + BATCH).map(item => item.id).join(',')}`);
      for (const item of answer.images || []) {
        if (!isImage(item.src)) continue;
        const saved = { id: String(item.id), v: Number(item.v), image: item.src };
        cache.set(saved.id, saved);
        save('shared', saved).catch(error => console.error(error));
      }
    }
  }

  async function publish({ name, kind, image }) {
    const { id, v, key } = await send({ action: 'add', name, kind, image });
    // 清單重新讀取前就先列入，選單不用等。
    if (!has(id)) pictures = [{ id, v: Number(v), name, kind: kind || '' }, ...pictures];
    return { id, v, key: key || '' };
  }

  async function update({ id, key }, { name, image }) {
    const answer = await send({ action: 'update', id, key, name, image });
    return { id, key, v: answer.v };
  }

  return {
    enabled, load, images, image: known, publish, update,
    list: () => pictures, has, isLoaded: () => loaded, isOpen: () => open,
    share: { get: () => read('signature-label-share') !== 'no', set: value => write('signature-label-share', value ? 'yes' : 'no') },
    nickname: { get: () => read('signature-label-nickname'), set: value => write('signature-label-nickname', value.trim().slice(0, 20)) }
  };
}
