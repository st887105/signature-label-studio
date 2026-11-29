# 簽名球收藏標籤產生器

適用 75 × 18 mm 收藏標籤。姓名、隊伍、來源皆可留白。黑金、粉金及白金三款版型皆支援即時預覽和下載。所有標籤文字與檔案在瀏覽器內處理。

- PDF 為 A4，標籤置中靠上，列印選擇實際大小／100%。
- PNG 為 1500 × 360 px，含 508 dpi 解析度資訊。
- SVG 畫布為 75 × 18 mm，文字採瀏覽器或繪圖程式的繁中文字型。
- 手機可直接編輯與下載。精確列印請在 PDF 閱讀器關閉自動縮放。

## 部署

1. GitHub Pages 選擇從 `main` 的根目錄部署。
2. 建立 Google 試算表與獨立 Apps Script 專案。複製 `gas/Code.gs`，在指令碼屬性加入 `SPREADSHEET_ID`，執行一次 `setupDatabase`。
3. 將 Apps Script 部署成 Web 應用程式。以部署者身分執行，允許任何人讀取端點。保留 Google 試算表的私有權限。端點僅回傳三款版型的顯示名稱。
4. 把部署後的 `/exec` 網址填入 `config.js`。Apps Script 改版後，請更新既有部署版本。
5. 如試算表暫時無法連線，網站仍可用內建版型完成預覽與匯出。可在瀏覽器開啟 Apps Script 端點確認 JSON 的 `ok` 為 `true`。

## 版本紀錄

- v1.0.1（2026-11-29）接上正式 Apps Script 端點，讀取 Google Sheets 的版型顯示名稱。

- v1.0.0（2026-11-29）初版提供三種版型、選填欄位、PNG／SVG／A4 PDF 與 Google Sheets 版型名稱。
