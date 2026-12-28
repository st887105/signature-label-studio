/**
 * 簽名標籤工作室：共用圖庫與管理者後台 v1.0
 *
 * 這份程式綁在一份專用試算表上（試算表 → 擴充功能 → Apps Script）。
 * 第一次使用：執行 setup()，會在這份試算表建立三個分頁，並建立圖片資料夾。
 * 權限只要求：這份試算表、這個程式自己建立的雲端硬碟檔案、讀取這些檔案的連線、執行者的電子郵件。
 * 同一份程式開兩個部署，執行身分都是「我」：
 *   1. 公開圖庫：存取「所有人」。只能讀使用中的圖片、新增圖片，不會輸出網頁。
 *   2. 管理者後台：存取「只有我自己」。
 * 刪除、還原、暫停上傳每次都在這裡確認是擁有者本人。這份程式不含任何密碼或金鑰。
 *
 * 圖片列只改狀態、不刪列，列號固定，所以多人同時上傳不需要鎖住整支程式。
 */
const VERSION = '1.0';
const TABS = {
  config: ['設定', ['項目', '內容', '說明']],
  pictures: ['圖片', ['編號', '時間', '名稱', '種類', '寬', '高', '大小KB', '裝置代號', '暱稱', '檔案ID', '狀態', '版本', '金鑰雜湊', '內容雜湊', '異動時間']],
  log: ['紀錄', ['時間', '動作', '編號', '名稱', '裝置代號', '暱稱']]
};
const DEFAULTS = [
  ['開放上傳', '是', '是／否。也可在管理者後台切換'],
  ['每台裝置每日上限', 20, '新增與更新合計'],
  ['全站每日上限', 200, '新增與更新合計'],
  ['圖片總數上限', 500, '只算使用中的圖片']
];
const KINDS = ['隊徽', '商家／活動', '應援團'];
const LIVE = '使用中';
const GONE = '已刪除';
const MAX_BYTES = 1200000;
const MAX_SIDE = 1000;

/* ---------- 安裝 ---------- */
function setup() {
  const store = PropertiesService.getScriptProperties();
  const book = book_();
  Object.keys(TABS).forEach(key => {
    if (book.getSheetByName(TABS[key][0])) return;
    const sheet = book.insertSheet(TABS[key][0]);
    sheet.getRange(1, 1, 1, TABS[key][1].length).setValues([TABS[key][1]]).setFontWeight('bold');
    sheet.setFrozenRows(1);
    if (key === 'config') sheet.getRange(2, 1, DEFAULTS.length, 3).setValues(DEFAULTS);
  });
  const names = Object.keys(TABS).map(key => TABS[key][0]);
  book.getSheets().filter(sheet => !names.includes(sheet.getName()) && !sheet.getLastRow()).forEach(sheet => book.deleteSheet(sheet));
  if (!store.getProperty('FOLDER_ID')) {
    store.setProperties({ FOLDER_ID: Drive.Files.create({ name: '簽名標籤工作室｜共用圖庫圖片', mimeType: 'application/vnd.google-apps.folder' }, null, { fields: 'id' }).id });
  }
  console.log('完成：' + book.getUrl());
  return book.getUrl();
}

const book_ = () => SpreadsheetApp.getActiveSpreadsheet();
const sheet_ = key => book_().getSheetByName(TABS[key][0]);

function rows_(key) {
  const sheet = sheet_(key);
  const count = sheet.getLastRow() - 1;
  if (count < 1) return [];
  const head = TABS[key][1];
  return sheet.getRange(2, 1, count, head.length).getValues().map((values, index) => {
    const row = { _row: index + 2 };
    head.forEach((name, column) => { row[name] = values[column]; });
    return row;
  });
}

function change_(row, values) {
  const head = TABS.pictures[1];
  Object.keys(values).forEach(name => sheet_('pictures').getRange(row._row, head.indexOf(name) + 1).setValue(values[name]));
}

function config_() {
  const found = {};
  rows_('config').forEach(row => { found[row['項目']] = row['內容']; });
  const limit = name => {
    const value = Number(found[name]);
    return value >= 0 && found[name] !== '' ? value : DEFAULTS.find(item => item[0] === name)[1];
  };
  return {
    open: String(found['開放上傳'] === undefined ? '是' : found['開放上傳']).trim() === '是',
    device: limit('每台裝置每日上限'), site: limit('全站每日上限'), total: limit('圖片總數上限')
  };
}

/* ---------- 公開圖庫 ---------- */
function doGet(event) {
  const query = (event && event.parameter) || {};
  if (query.action === 'list') return answer_(() => list_());
  if (query.action === 'images') return answer_(() => images_(query.ids));
  if (!isOwner_()) return answer_(() => { throw problem_('沒有這個功能。'); });
  return HtmlService.createHtmlOutputFromFile('Admin').setTitle('簽名標籤工作室：管理者後台')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function doPost(event) {
  return answer_(() => {
    const text = String((event && event.postData && event.postData.contents) || '');
    if (text.length > MAX_BYTES * 1.4) throw problem_('圖片太大，請換一張。');
    let body;
    try { body = JSON.parse(text); } catch (error) { throw problem_('資料格式不對。'); }
    if (!body || typeof body !== 'object') throw problem_('資料格式不對。');
    if (body.action === 'add') return add_(body);
    if (body.action === 'update') return update_(body);
    throw problem_('沒有這個功能。');
  });
}

// 給使用者看的訊息另外標記，其他錯誤只寫進執行紀錄，不對外顯示細節。
function problem_(text) {
  const error = new Error(text);
  error.shown = true;
  return error;
}

function answer_(work) {
  let result;
  try {
    result = Object.assign({ ok: true }, work());
  } catch (error) {
    if (!error.shown) console.error(error);
    result = { ok: false, message: error.shown ? error.message : '共用圖庫暫時無法使用，請稍後再試。' };
  }
  return ContentService.createTextOutput(JSON.stringify(result)).setMimeType(ContentService.MimeType.JSON);
}

// 公開清單不含裝置代號與暱稱。
function list_() {
  return {
    version: VERSION, open: config_().open,
    pictures: rows_('pictures').filter(row => row['狀態'] === LIVE).reverse().map(row => ({
      id: String(row['編號']), v: Number(row['版本']), name: String(row['名稱']), kind: String(row['種類'])
    }))
  };
}

function images_(ids) {
  const wanted = String(ids || '').split(',').slice(0, 6);
  return { images: pictures_(rows_('pictures').filter(row => row['狀態'] === LIVE && wanted.includes(String(row['編號'])))) };
}

// 圖片檔只有這個程式讀得到，一次把需要的幾張一起讀出來。
function pictures_(rows) {
  if (!rows.length) return [];
  const token = ScriptApp.getOAuthToken();
  const answers = UrlFetchApp.fetchAll(rows.map(row => ({
    url: 'https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(row['檔案ID']) + '?alt=media',
    headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true
  })));
  return rows.map((row, index) => {
    const good = answers[index].getResponseCode() === 200;
    if (!good) console.error('讀不到圖片 ' + row['編號'] + '：' + answers[index].getResponseCode());
    return { id: String(row['編號']), v: Number(row['版本']), src: good ? 'data:image/png;base64,' + Utilities.base64Encode(answers[index].getContent()) : '' };
  });
}

function add_(body) {
  const who = visitor_(body);
  const name = name_(body.name);
  const kind = KINDS.includes(body.kind) ? body.kind : KINDS[0];
  const png = readPng_(body.image);
  const mark = hash_(png.bytes);
  const rows = rows_('pictures').filter(row => row['狀態'] === LIVE);
  const same = rows.find(row => row['內容雜湊'] === mark);
  if (same) return { id: String(same['編號']), v: Number(same['版本']), same: true };
  allow_(who, rows.length);
  const id = 'P' + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  const key = Utilities.getUuid() + Utilities.getUuid();
  const now = new Date();
  const file = saveFile_(png.bytes, id, 1);
  sheet_('pictures').appendRow([id, now, cell_(name), kind, png.width, png.height, Math.round(png.bytes.length / 1024),
    who.device, cell_(who.nickname), file, LIVE, 1, hash_(key), mark, now]);
  log_('新增', id, name, who);
  return { id: id, v: 1, key: key };
}

// 上傳的人在自己的裝置調整去背或改名後，用上傳時拿到的金鑰更新同一張。
function update_(body) {
  const who = visitor_(body);
  const row = rows_('pictures').find(item => String(item['編號']) === String(body.id));
  if (!row || row['狀態'] !== LIVE || !body.key || row['金鑰雜湊'] !== hash_(String(body.key))) throw problem_('這張圖不能更新。');
  allow_(who, 0);
  const name = name_(body.name);
  const png = readPng_(body.image);
  const mark = hash_(png.bytes);
  const values = { '名稱': cell_(name), '異動時間': new Date() };
  let version = Number(row['版本']);
  if (mark !== row['內容雜湊']) {
    version++;
    const file = saveFile_(png.bytes, row['編號'], version);
    trash_(row['檔案ID'], true);
    Object.assign(values, { '檔案ID': file, '寬': png.width, '高': png.height, '大小KB': Math.round(png.bytes.length / 1024), '版本': version, '內容雜湊': mark });
  }
  change_(row, values);
  log_('更新', row['編號'], name, who);
  return { id: String(row['編號']), v: version };
}

function visitor_(body) {
  const device = String(body.device || '');
  if (!/^[a-z0-9-]{10,40}$/.test(device)) throw problem_('資料格式不對。');
  return { device: device, nickname: clean_(body.nickname, 20) };
}

function allow_(who, count) {
  const config = config_();
  if (!config.open) throw problem_('共用圖庫目前暫停上傳。');
  if (count >= config.total) throw problem_('共用圖庫已經滿了。');
  const day = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyyMMdd');
  const today = rows_('log').filter(row => ['新增', '更新'].includes(row['動作'])
    && row['時間'] instanceof Date && Utilities.formatDate(row['時間'], 'Asia/Taipei', 'yyyyMMdd') === day);
  if (today.length >= config.site) throw problem_('今天的共用上傳次數已經用完，明天再試。');
  if (today.filter(row => row['裝置代號'] === who.device).length >= config.device) throw problem_('這台裝置今天的共用上傳次數已經用完，明天再試。');
}

const clean_ = (value, length) => String(value === undefined || value === null ? '' : value).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, length);
const name_ = value => clean_(value, 40) || '未命名圖片';
// 開頭是 = + - @ 的文字不能被試算表當成公式。
const cell_ = value => /^[=+\-@']/.test(value) ? "'" + value : value;

function log_(action, id, name, who) {
  sheet_('log').appendRow([new Date(), action, id, cell_(name), who.device, cell_(who.nickname)]);
}

function hash_(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value).map(byte => ('0' + (byte & 255).toString(16)).slice(-2)).join('');
}

function saveFile_(bytes, id, version) {
  const name = id + '_v' + version + '.png';
  const folder = PropertiesService.getScriptProperties().getProperty('FOLDER_ID');
  return Drive.Files.create({ name: name, parents: [folder] }, Utilities.newBlob(bytes, 'image/png', name), { fields: 'id' }).id;
}

function trash_(file, gone) {
  try { Drive.Files.update({ trashed: gone }, file); return true; } catch (error) { console.error(error); return false; }
}

/* ---------- 圖片檢查 ---------- */
// 逐段檢查 PNG，只留下畫面需要的區段重新組檔。夾帶在檔案裡的文字、位置資訊或其他內容都會去掉。
function readPng_(image) {
  const match = /^data:image\/png;base64,([A-Za-z0-9+\/]+={0,2})$/.exec(String(image || ''));
  const wrong = () => problem_('圖片格式不對，請換一張。');
  if (!match) throw wrong();
  let data;
  try { data = Utilities.base64Decode(match[1]); } catch (error) { throw wrong(); }
  if (data.length > MAX_BYTES) throw problem_('圖片太大，請換一張。');
  const at = i => data[i] & 255;
  const number = i => at(i) * 16777216 + at(i + 1) * 65536 + at(i + 2) * 256 + at(i + 3);
  if ([137, 80, 78, 71, 13, 10, 26, 10].some((byte, i) => at(i) !== byte)) throw wrong();
  const parts = [[0, 8]];
  let offset = 8;
  let width = 0;
  let height = 0;
  let pixels = false;
  let ended = false;
  while (!ended) {
    if (offset + 12 > data.length) throw wrong();
    const length = number(offset);
    const next = offset + 12 + length;
    if (next > data.length) throw wrong();
    const type = String.fromCharCode(at(offset + 4), at(offset + 5), at(offset + 6), at(offset + 7));
    if ((offset === 8) !== (type === 'IHDR')) throw wrong();
    if (number(next - 4) !== crc_(data, offset + 4, next - 4)) throw wrong();
    if (type === 'IHDR') {
      if (length !== 13) throw wrong();
      width = number(offset + 8);
      height = number(offset + 12);
      if (!width || !height || width > MAX_SIDE || height > MAX_SIDE) throw wrong();
    }
    if (type === 'IDAT') pixels = true;
    if (['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND'].includes(type)) parts.push([offset, next]);
    ended = type === 'IEND';
    offset = next;
  }
  if (!pixels) throw wrong();
  let bytes = [];
  parts.forEach(part => { bytes = bytes.concat(data.slice(part[0], part[1])); });
  return { bytes: bytes, width: width, height: height };
}

let table;
function crc_(data, from, to) {
  if (!table) {
    table = [];
    for (let n = 0; n < 256; n++) {
      let value = n;
      for (let bit = 0; bit < 8; bit++) value = (value & 1) ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
      table.push(value >>> 0);
    }
  }
  let crc = 0xffffffff;
  for (let i = from; i < to; i++) crc = table[(crc ^ data[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/* ---------- 管理者後台（只有擁有者本人） ---------- */
function isOwner_() {
  const visitor = String(Session.getActiveUser().getEmail() || '');
  return visitor !== '' && visitor === String(Session.getEffectiveUser().getEmail());
}

function owner_() {
  if (!isOwner_()) throw new Error('只有管理者可以使用。');
  return { device: '管理者', nickname: '' };
}

const time_ = value => value instanceof Date ? Utilities.formatDate(value, 'Asia/Taipei', 'yyyy/MM/dd HH:mm') : String(value);

function adminState() {
  owner_();
  const config = config_();
  const pictures = rows_('pictures').reverse().map(row => ({
    id: String(row['編號']), v: Number(row['版本']), time: time_(row['時間']), changed: time_(row['異動時間']), name: String(row['名稱']), kind: String(row['種類']),
    size: row['寬'] + ' × ' + row['高'] + ' px，' + row['大小KB'] + ' KB', device: String(row['裝置代號']), nickname: String(row['暱稱']), live: row['狀態'] === LIVE
  }));
  return {
    open: config.open, limits: config, sheet: book_().getUrl(),
    live: pictures.filter(item => item.live), gone: pictures.filter(item => !item.live).slice(0, 200),
    log: rows_('log').slice(-200).reverse().map(row => ({
      time: time_(row['時間']), action: String(row['動作']), id: String(row['編號']), name: String(row['名稱']), device: String(row['裝置代號']), nickname: String(row['暱稱'])
    }))
  };
}

function adminImages(ids) {
  owner_();
  const wanted = (Array.isArray(ids) ? ids : []).map(String).slice(0, 6);
  return pictures_(rows_('pictures').filter(row => wanted.includes(String(row['編號']))));
}

// 檔案移到雲端硬碟垃圾桶，30 天內可在後台還原。
function adminDelete(ids) {
  const who = owner_();
  const wanted = (Array.isArray(ids) ? ids : []).map(String).slice(0, 100);
  rows_('pictures').filter(row => row['狀態'] === LIVE && wanted.includes(String(row['編號']))).forEach(row => {
    change_(row, { '狀態': GONE, '異動時間': new Date() });
    trash_(row['檔案ID'], true);
    log_('刪除', row['編號'], String(row['名稱']), who);
  });
  return adminState();
}

function adminRestore(id) {
  const who = owner_();
  const row = rows_('pictures').find(item => String(item['編號']) === String(id));
  if (row && row['狀態'] === GONE) {
    if (!trash_(row['檔案ID'], false)) throw new Error('這張圖的檔案已經不在垃圾桶，無法還原。');
    change_(row, { '狀態': LIVE, '異動時間': new Date() });
    log_('還原', row['編號'], String(row['名稱']), who);
  }
  return adminState();
}

function adminOpen(open) {
  const who = owner_();
  const row = rows_('config').find(item => item['項目'] === '開放上傳');
  if (row) sheet_('config').getRange(row._row, 2).setValue(open ? '是' : '否');
  else sheet_('config').appendRow(['開放上傳', open ? '是' : '否', '']);
  log_(open ? '開放上傳' : '暫停上傳', '', '', who);
  return adminState();
}
