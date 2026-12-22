# Ro_Hans_Viewer

## RO 倖存者・HANS BOSS 卡片圖鑑

**[線上圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/)** · [查看水晶龍卡片](https://hsu098.github.io/Ro_Hans_Viewer/#card-4419) · [部署狀態](https://github.com/HSU098/Ro_Hans_Viewer/actions/workflows/pages.yml)

[核對表與完整效果](docs/VERIFICATION.md) · [CSV](site/cards.csv) · [JSON](site/cards.json) · [維護計畫](docs/PLAN.md) · [GitHub Pages 發布指南](docs/GITHUB_PAGES.md)

首批依 [HANS 遊戲](https://ro.hans-webgametw.com/) V0.28.42 整理 10 張一般遠征 MVP 原卡，涵蓋四章、七個裝備部位。2026-12-22 核對。資料來自同站公開用戶端與遊戲公告，實際掉率待確認。

## 查卡

1. 使用手機或電腦開啟線上圖鑑。也可[下載專案](https://github.com/HSU098/Ro_Hans_Viewer/archive/refs/heads/main.zip)並解壓縮，直接開啟 `site/index.html`。
2. 輸入「護盾」、「水晶龍」或「深淵」，也可以空白分隔多個詞。搜尋同時比對屬性、特效、頭目、關卡、章節、部位及卡片 ID。
3. 依章節、部位、效果組合篩選。選取卡片查看完整效果和來源備註。按星號加入本機收藏，換裝置時不會同步。
4. 從線上版的卡片明細複製連結。離線檔案開啟時改為複製卡片文字。CSV 與 JSON 下載都包含完整清單。

## 維護

使用 Node.js 24，網站無須安裝套件。只檢查目前遊戲來源版本時另需 curl。更新 `site/cards.json` 後先產生網頁內嵌資料與 CSV，再跑測試。

```sh
node tools/build.mjs
node --test tests/*.test.mjs
```

可選用 `node tools/check-source.mjs` 檢查同站三個公開檔案的版本指紋。它只比對來源，不自動修改卡片。網站本身完全不需要向遊戲取資料。

## 使用範圍

玩家自製的非官方查詢工具。站內示意插畫為 AI 生成，未使用遊戲原圖。遊戲相關名稱與權利屬各權利人。更正資料時請提供遊戲版號、卡片 ID 和可公開的遊戲內依據，不要提供帳號、聊天或私人畫面。
