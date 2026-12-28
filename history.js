import { getSize } from './sizes.js?v=1.7.0';
import { keepRecent, newId, readAll, remove, saveRecent } from './store.js?v=1.8.0';

export const LIMIT = 10;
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

// 每次下載單張標籤記一筆，只留最近 10 筆。內容完全相同的標籤會更新時間，不重複佔位。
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
      empty.textContent = '還沒有紀錄。下載 PDF、PNG 或 SVG 後會出現在這裡。';
      list.append(empty);
    }
    for (const record of records) {
      const { state } = record;
      const size = getSize(state.size);
      const card = document.createElement('article');
      card.className = 'history-item';
      const image = document.createElement('img');
      image.width = 750;
      image.height = 180;
      image.alt = `${state.name || '空白標籤'}的標籤預覽`;
      const title = document.createElement('strong');
      title.textContent = [state.name || '空白標籤', state.team, state.cheer].filter(Boolean).join(' · ');
      const detail = document.createElement('p');
      detail.className = 'hint';
      detail.textContent = `${time.format(record.at)} · ${size.label} ${size.width} × ${size.height} mm · ${record.format.toUpperCase()}`;
      const actions = document.createElement('div');
      actions.className = 'batch-actions';
      actions.append(
        button('重新編輯', () => restore(state)),
        button(`再下載 ${record.format.toUpperCase()}`, async event => {
          const done = await download(state, record.format, event.currentTarget);
          message.textContent = done ? `${record.format.toUpperCase()} 已下載。` : '下載失敗，請再試一次。';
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

  void refresh();
  return async function add(state, format) {
    const record = { id: newId(), at: Date.now(), format, state };
    const text = JSON.stringify(state);
    const isSame = old => JSON.stringify(old.state) === text;
    try {
      await saveRecent(record, LIMIT, isSame);
      message.textContent = '';
      await refresh();
    } catch (error) {
      console.error(error);
      records = keepRecent(records, record, LIMIT, isSame).kept;
      message.textContent = '瀏覽器沒有空間或不允許儲存，這一筆只會保留到關閉頁面。';
      render();
    }
  };
}
