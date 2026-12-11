# 作品集的訪客簽到

## 直接開啟作品集

解壓後雙擊根目錄的 index.html。首頁的星空開場會出現「我不是機器人」。勾選後會亮起一個短暫的勾勾，接著進到作品集。也能按「先瀏覽」，之後從右上角的訪客面板簽到。設定「減少動態效果」的瀏覽器會直接完成勾選。

### 用 GitHub Pages 公開

把作品集檔案放到 GitHub Pages 的發佈目錄就能使用開場勾選和所有作品日誌。GitHub Pages 提供靜態網頁。若要讓不同讀者看到同一份簽到人數、最近來訪及留言，需要一個共用資料庫和接收資料的 API。[GitHub Pages 說明](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

## 接上共享紀錄

這個資料夾附有已寫好的 Cloudflare Worker 和 D1 資料表。Cloudflare 在這個範例只接收和保存紀錄。開場勾選由作品集自己處理。

1. 在 D1 建立資料庫並執行本資料夾的 schema.sql。原檔可重複執行，已有的簽到資料會保留。
2. 建立 Cloudflare Worker，放入 worker.mjs 的完整內容。新增 D1 綁定，名稱填 DB，選剛建立的資料庫。新增文字變數 SITE_ORIGIN，填入作品集的 HTTPS 來源，例如 https://mo0910513-jpg.github.io，再部署 Worker。[Cloudflare D1 與 Worker 設定](https://developers.cloudflare.com/d1/get-started/)
3. 在作品集的 visitors/config.js 填入 Worker 的 HTTPS 根網址。GitHub Pages 同一份發佈目錄要一併包含 visitors 資料夾。新資料庫的 /v1/summary 會回傳 total 為 0 和兩個空清單。用第一個瀏覽器勾選後，再切換作品頁，總數會維持 1。用另一個瀏覽器勾選後，總數會增加。

### 資料如何計算

- 每個簽到的瀏覽器使用一組隨機識別碼。共用資料庫保存其雜湊、時間、該次入口頁，以及訪客自願公開的文字。重整或切換作品頁沿用同一組識別碼。
- 最近來訪顯示五筆，每個瀏覽器最多一筆。同一瀏覽器相隔半小時再次開啟作品集會更新最近來訪。公開留言可從原瀏覽器修改或撤下。
- 此功能統計簽到瀏覽器。勾選是訪客自行確認，無法判斷操作者身分或排除自動化程式。
