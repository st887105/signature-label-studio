import { countSizes } from './layout.js?v=1.12.0';
import { newId, readAll, remove, save } from './store.js?v=1.12.0';

// A4 清單的自動備份：內容就是「下載清單 JSON 備份」的清單部分，只存在這個瀏覽器，不會傳到網路。
const LIMIT = 20;
const SAFE = 5;
const SPAN = 10 * 60 * 1000;
const list = document.getElementById('backup-list');
const title = document.getElementById('backup-title');
const message = document.getElementById('backup-message');
const time = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const content = ({ items, margins }) => JSON.stringify([items, margins]);

function button(label, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'batch-small';
  element.textContent = label;
  element.addEventListener('click', action);
  return element;
}

// read：取目前的清單 { items, margins }；restore、download：按下還原或下載時處理那一份。
export function setupBackups({ read, restore, download }) {
  let records = [];
  let timer = 0;
  let works = true;
  let queue = load();

  async function load() {
    try {
      records = (await readAll('lists')).sort((a, b) => b.at - a.at);
    } catch (error) {
      fail(error);
    }
    render();
  }

  function fail(error) {
    console.error(error);
    works = false;
    message.textContent = '瀏覽器沒有空間或不允許儲存，自動備份沒有成功，請按「下載清單 JSON 備份」。';
  }

  // 空間不足時先淘汰最舊的備份再試，但最近 5 份一定留著。
  async function put(record) {
    const old = records.filter(item => item.id !== record.id);
    for (;;) {
      try {
        await save('lists', record);
        break;
      } catch (error) {
        if (old.length <= SAFE || error?.name !== 'QuotaExceededError') throw error;
        const oldest = old.pop();
        await remove('lists', oldest.id);
        records = records.filter(item => item !== oldest);
      }
    }
    const kept = [];
    for (const item of old) {
      if (kept.length < LIMIT - 1 && content(item) !== content(record)) kept.push(item);
      else await remove('lists', item.id);
    }
    records = [record, ...kept];
  }

  // 十分鐘內的連續修改寫在同一份。張數變少、清空、匯入與還原之前的內容各自留一份，不會被後來的修改蓋掉。
  async function write(data, seal) {
    if (!data.items.length) return;
    const now = Date.now();
    const latest = records[0];
    const same = latest && content(latest) === content(data);
    if (same && (!seal || latest.sealed)) return;
    const fewer = Boolean(latest) && data.items.length < latest.items.length;
    const go = latest && !latest.sealed && (same || (now - latest.start < SPAN && (!fewer || latest.fewer)));
    try {
      await put({
        id: go ? latest.id : newId(),
        start: go ? latest.start : now,
        at: same ? latest.at : now,
        fewer: same ? latest.fewer : fewer,
        sealed: seal,
        ...data
      });
      works = true;
      message.textContent = '';
    } catch (error) {
      fail(error);
    }
    render();
  }

  function keep(seal = true) {
    clearTimeout(timer);
    timer = 0;
    const data = read();
    queue = queue.then(() => write(data, seal));
    return queue;
  }

  function render() {
    const [latest] = records;
    title.textContent = latest ? `自動備份（最近 ${time.format(latest.at)}，${latest.items.length} 張）` : '自動備份（還沒有）';
    list.replaceChildren(...records.map(record => {
      const row = document.createElement('div');
      row.className = 'list-row';
      const text = document.createElement('div');
      const name = document.createElement('strong');
      name.textContent = `${time.format(record.at)} · ${record.items.length} 張`;
      const detail = document.createElement('p');
      detail.className = 'hint';
      const names = record.items.map(item => item.name || '空白標籤');
      detail.textContent = `${countSizes(record.items)}｜${names.slice(0, 4).join('、')}${names.length > 4 ? '…' : ''}`;
      text.append(name, detail);
      const actions = document.createElement('div');
      actions.className = 'batch-actions';
      actions.append(
        button('還原', () => restore(record)),
        button('下載 JSON', () => download(record)),
        button('刪除', async () => {
          try {
            await remove('lists', record.id);
          } catch (error) {
            console.error(error);
          }
          records = records.filter(item => item !== record);
          render();
        })
      );
      row.append(text, actions);
      return row;
    }));
  }

  const flush = () => { if (timer) void keep(false); };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });

  return {
    changed() {
      clearTimeout(timer);
      timer = setTimeout(() => keep(false), 600);
    },
    keep,
    works: () => works
  };
}
