import { getSize } from './sizes.js?v=1.7.0';
import { keepRecent, newId, readAll, remove, saveRecent } from './store.js?v=1.11.0';

export const LIMIT = 10;
const LISTED = { a4: 'A4 清單', 'a4-pdf': 'A4 PDF', 'a4-docx': 'A4 Word', 'a4-before': '先前的 A4 清單' };
const list = document.getElementById('history-list');
const message = document.getElementById('history-message');
const time = new Intl.DateTimeFormat('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

function button(label, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'batch-small';
  element.textContent = label;
  element.addEventListener('click', action);
  return element;
}

// 下載單張、加入 A4 清單與下載整份 A4 都會記錄，只留最近 10 張。內容完全相同的標籤會更新時間，不重複佔位。
export function setupHistory({ draw, restore, download }) {
  let records = [];
  let urls = [];

  async function show(image, state) {
    try {
      const url = URL.createObjectURL(new Blob([await draw(state)], { type: 'image/svg+xml;charset=utf-8' }));
      if (!image.isConnected) return URL.revokeObjectURL(url);
      urls.push(url);
      image.src = url;
    } catch (error) {
      console.error(error);
      image.alt = '預覽無法載入';
    }
  }

  function render() {
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
    list.replaceChildren();
    if (!records.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = '還沒有紀錄。做好的標籤下載後，或加入 A4 清單，就會出現在這裡。';
      list.append(empty);
    }
    for (const record of records) {
      const { state } = record;
      const size = getSize(state.size);
      const listed = LISTED[record.format];
      const type = listed ? 'png' : record.format;
      const words = [state.name, state.team, state.cheer].filter(Boolean).join(' · ') || state.source || '空白標籤';
      const card = document.createElement('article');
      card.className = 'history-item';
      const image = document.createElement('img');
      image.width = 750;
      image.height = 180;
      image.alt = `${state.name || words}的標籤預覽`;
      const title = document.createElement('strong');
      title.textContent = words;
      const detail = document.createElement('p');
      detail.className = 'hint';
      const at = record.format === 'a4-before' ? '' : `${time.format(record.at)} · `;
      detail.textContent = `${at}${size.label} ${size.width} × ${size.height} mm · ${listed || type.toUpperCase()}`;
      const actions = document.createElement('div');
      actions.className = 'batch-actions';
      actions.append(
        button('重新編輯', () => restore(state)),
        button(`${listed ? '下載' : '再下載'} ${type.toUpperCase()}`, async event => {
          const done = await download(state, type, event.currentTarget);
          message.textContent = done ? `${type.toUpperCase()} 已下載。` : '下載失敗，請再試一次。';
        }),
        button('刪除', async () => {
          try {
            await remove('history', record.id);
          } catch (error) {
            console.error(error);
          }
          records = records.filter(item => item !== record);
          render();
        })
      );
      card.append(image, title, detail, actions);
      list.append(card);
      void show(image, state);
    }
  }

  async function refresh() {
    try {
      records = (await readAll('history')).sort((a, b) => b.at - a.at).slice(0, LIMIT);
    } catch (error) {
      console.error(error);
      message.textContent = '這個瀏覽器不允許儲存，紀錄只會保留到關閉頁面。';
    }
    render();
  }

  const isSame = (a, b) => (a.key && a.key === b.key) || JSON.stringify(a.state) === JSON.stringify(b.state);

  // 一次記一張或多張（由舊到新）。entries：{ state, format, key }，key 代表標籤內容，相同就只留一筆。
  async function add(entries) {
    const now = Date.now();
    const added = entries.slice(-LIMIT).map((entry, i, all) => {
      // 從 A4 清單來的內容不含選單選項；已經有同一張的完整紀錄就沿用，重新編輯時選單才會對上。
      const known = entry.plain && records.find(old => old.key === entry.key);
      return { id: newId(), at: now - all.length + 1 + i, format: entry.format, key: entry.key, state: known ? known.state : entry.state };
    });
    if (!added.length) return;
    try {
      await saveRecent(added, LIMIT, isSame);
      message.textContent = '';
      await refresh();
    } catch (error) {
      console.error(error);
      records = keepRecent(records, added, LIMIT, isSame);
      message.textContent = '瀏覽器沒有空間或不允許儲存，新的紀錄只會保留到關閉頁面。';
      render();
    }
  }

  return { add, ready: refresh(), count: () => records.length };
}
