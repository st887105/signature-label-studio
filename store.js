// 自訂應援團、生成紀錄與上傳過的圖片存在這個瀏覽器的 IndexedDB，不佔用 A4 清單的 localStorage 空間。
// 圖片獨立一個資料庫：不必升級舊資料庫的版本，其他分頁還開著舊版網站或退回舊版時都不受影響。
const databases = {
  'signature-label-studio': ['history', 'cheer'],
  'signature-label-pictures': ['pictures'],
  'signature-label-shared': ['shared']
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

// 新增、去除重複與淘汰最舊一筆在同一個交易完成；空間不足時整批取消，舊紀錄不受影響。
export function saveRecent(record, limit, isSame) {
  return run('history', 'readwrite', records => {
    records.put(record);
    const all = records.getAll();
    all.onsuccess = () => keepRecent(all.result, record, limit, isSame).dropped
      .forEach(old => records.delete(old.id));
  });
}

export function keepRecent(records, record, limit, isSame) {
  const others = records.filter(old => old.id !== record.id);
  const kept = [record, ...others.filter(old => !isSame(old)).sort((a, b) => b.at - a.at)].slice(0, limit);
  return { kept, dropped: others.filter(old => !kept.includes(old)) };
}
