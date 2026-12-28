// 自訂應援團與生成紀錄存在這個瀏覽器的 IndexedDB，不佔用 A4 清單的 localStorage 空間。
const DATABASE = 'signature-label-studio';
let opening;

function open() {
  opening ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('history', { keyPath: 'id' });
      request.result.createObjectStore('cheer', { keyPath: 'id' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  return opening;
}

async function run(store, mode, work) {
  const database = await open();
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
