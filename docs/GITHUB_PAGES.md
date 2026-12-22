# Ro_Hans_Viewer 發布與回復指南

[公開圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/) · [儲存庫](https://github.com/HSU098/Ro_Hans_Viewer) · [部署紀錄](https://github.com/HSU098/Ro_Hans_Viewer/actions/workflows/pages.yml)

## 1. 首次啟用 GitHub Pages

1. 由儲存庫管理者確認 GitHub Actions 已啟用，並允許此工作流程使用的 GitHub 官方 Actions。
2. 到 [Pages 設定](https://github.com/HSU098/Ro_Hans_Viewer/settings/pages) 的 **Build and deployment → Source** 選 **GitHub Actions**，使用本專案的工作流程。[設定 Pages 來源](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. 建議在 **Settings → Environments → github-pages** 將部署來源限制為 `main` 分支。若加入人工核准，部署會等到審核者放行。
4. 首次推送後，到 **Actions → Boss Cards Pages** 查看結果。若先前因 Pages 尚未啟用而失敗，設定完成後選 **Run workflow**，指定 `main` 並執行。手動按鈕須等工作流程存在預設分支後才可用，建議預設分支設為 `main`。[手動執行工作流程](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow)
5. 等 `verify` 和 `deploy` 成功，從部署結果或 **Settings → Pages** 複製實際網址。分享這個網址給讀者。

## 2. 後續更新

維護者可直接更新 `main` 或先用 PR 審核。PR 只跑測試，合併或直接推送至 `main` 會在測試成功後自動部署。請在推送前同步遠端歷史，保留他人的修改，不強制推送。

遊戲資料只有 [HANS 網頁](https://ro.hans-webgametw.com/) 與其同站公開資源。可先執行 `node tools/check-source.mjs` 核對來源版本。若資源有變動，依[維護計畫](PLAN.md)複核後更新 `site/cards.json`，執行 `node tools/build.mjs` 同步網頁與 CSV。網站不讀取玩家身分，不自動登入或操作遊戲。部署流程不會自行改寫遊戲數值。

## 3. 每次提交與上線的檢查

- **推送前**執行 `node --test tests/*.test.mjs`，再用 `git diff --cached --name-only` 及 `git diff --cached` 逐項核對暫存檔案和差異。確認網站資料欄位有遊戲依據，未見的欄位標示「待確認」。僅提交專案自行撰寫的網頁、整理後的公開資料及必要維護檔。
- **禁止提交**遊戲原始 JS、整頁遊戲 HTML、快取、登入資料、聊天、角色畫面、封包、原始擷取檔，以及先前的 `docs/HANS_READ_SCOPE.*`。已被 Git 追蹤的檔案不受新增的 `.gitignore` 保護。
- **部署前**工作流程採用 [Node.js 24 LTS](https://nodejs.org/en/about/previous-releases) 跑測試，確認 `site/index.html` 存在且網站目錄沒有符號連結。PR 只執行檢查。推送至 `main` 或指定 `main` 手動執行才會打包 `site/`。目錄內每個檔案都應視為公開內容。
- **權限**檢查工作只給 `contents: read`。部署工作只取得 `pages: write` 與 `id-token: write`，由 GitHub 自行處理短效部署身分。無須新增個人密鑰或遊戲憑證。[GitHub Pages 工作流程權限](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages)
- **上線後**用未登入的瀏覽器及手機開啟分享網址，核對卡片總數、卡名搜尋、篩選與重設、無結果提示、長效果文字換行及資料下載。若只有首頁可見，檢查資源是否誤用了網站根路徑，應能在 `/Ro_Hans_Viewer/` 子路徑載入。

## 4. 修正失敗與回復版本

| 情況 | 處理方式 |
| --- | --- |
| `verify` 失敗 | 檢查該次 Actions 紀錄、修正資料或網站後重新提交。此次不會部署。 |
| `deploy` 跳過 | PR 或非 `main` 手動執行只做測試。確認目標分支及核准狀態。 |
| 部署失敗 | 檢查 Pages 來源、Actions 使用限制、`github-pages` 環境和分支權限。修正後手動對最新 `main` 執行。 |
| 已發布的卡片資料錯誤 | 在原 PR 點 **Revert** 建立還原 PR，或提交修正。測試成功並合併後會重新發布，再核對手機與桌機畫面。[還原已合併的 PR](https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/reverting-a-pull-request) |

工作流程以完整提交 SHA 固定 [checkout](https://github.com/actions/checkout/releases/tag/v7.0.1)、[setup-node](https://github.com/actions/setup-node/releases/tag/v7.2.0)、[upload-pages-artifact](https://github.com/actions/upload-pages-artifact/releases/tag/v5.0.1) 和 [deploy-pages](https://github.com/actions/deploy-pages/releases/tag/v5.0.1)。更新時請一併核對官方版本與 SHA，再透過 PR 測試。
