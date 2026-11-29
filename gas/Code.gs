const SHEET_NAME = '版型設定';
const THEMES = [['black', '黑金'], ['pink', '粉金'], ['white', '白金']];

function database_() {
  const id = PropertiesService.getScriptProperties().getProperty('SPREADSHEET_ID');
  if (!id) throw new Error('請在指令碼屬性設定 SPREADSHEET_ID');
  return SpreadsheetApp.openById(id);
}

function setupDatabase() {
  const book = database_();
  const sheet = book.getSheetByName(SHEET_NAME) || book.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    const rows = [['版型代碼', '顯示名稱']].concat(THEMES);
    sheet.getRange(1, 1, rows.length, 2).setValues(rows);
    sheet.getRange(1, 1, 1, 2).setFontWeight('bold');
  }
  sheet.setFrozenRows(1);
  return book.getUrl();
}

function doGet() {
  let data;
  try {
    const sheet = database_().getSheetByName(SHEET_NAME);
    if (!sheet) throw new Error('請先執行 setupDatabase');
    const rows = sheet.getRange(2, 1, Math.max(1, sheet.getLastRow() - 1), 2).getDisplayValues();
    data = {
      ok: true,
      themes: THEMES.map(([id, defaultTitle]) => {
        const row = rows.find(([code]) => code.trim() === id);
        return { id, title: (row && row[1].trim().slice(0, 12)) || defaultTitle };
      })
    };
  } catch (error) {
    console.error(error);
    data = { ok: false };
  }
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
