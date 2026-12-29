// 自訂應援團、生成紀錄、A4 清單的自動備份與上傳過的圖片存在這個瀏覽器的 IndexedDB，不佔用 A4 清單的 localStorage 空間。
// 圖片獨立一個資料庫：不必升級舊資料庫的版本，其他分頁還開著舊版網站或退回舊版時都不受影響。
const databases = {
  'signature-label-studio': ['history', 'cheer'],
  'signature-label-pictures': ['pictures'],
  'signature-label-shared': ['shared'],
  'signature-label-backups': ['lists']
};
const opening = new Map();

function open(store) {
  const name = Object.keys(databases).find(key => databases[key].includes(store));
  if (!opening.has(name)) {
    opening.set(name, new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => databases[name].forEach(item => request.result.createObjectStore(item, { keyPath: 'id' }));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }));
  }
  return opening.get(name);
}

async function run(store, mode, work) {
  const database = await open(store);
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(store, mode);
    const request = work(transaction.objectStore(store));
    transaction.oncomplete = () => resolve(request?.result);
    transaction.onerror = () => reject(transaction.error);
    transaction.onabort = () => reject(transaction.error);
  });
}

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
export const readAll = store => run(store, 'readonly', records => records.getAll());
export const save = (store, record) => run(store, 'readwrite', records => records.put(record));
export const remove = (store, id) => run(store, 'readwrite', records => records.delete(id));

// 一次加入一筆或多筆（由舊到新）。新增、去除重複與淘汰最舊的在同一個交易完成；空間不足時整批取消，舊紀錄不受影響。
export function saveRecent(added, limit, isSame) {
  return run('history', 'readwrite', records => {
    added.forEach(record => records.put(record));
    const all = records.getAll();
    all.onsuccess = () => {
      const kept = new Set(keepRecent(all.result, added, limit, isSame).map(record => record.id));
      all.result.forEach(old => { if (!kept.has(old.id)) records.delete(old.id); });
    };
  });
}

// 新的排前面，內容相同的只留最新一筆。
export function keepRecent(records, added, limit, isSame) {
  const ids = new Set(added.map(record => record.id));
  const kept = [];
  for (const record of [...[...added].reverse(), ...records.filter(old => !ids.has(old.id)).sort((a, b) => b.at - a.at)]) {
    if (kept.length < limit && !kept.some(newer => isSame(newer, record))) kept.push(record);
  }
  return kept;
}
