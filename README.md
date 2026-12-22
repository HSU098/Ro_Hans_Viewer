# Ro_Hans_Viewer

## RO 倖存者・HANS 世界圖鑑

**[關卡與掉落](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html)** · [怪物](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#monsters) · [BOSS](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#bosses) · [卡片與升級](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#cards) · [版本紀錄](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#news)

核對 HANS V0.28.42，收錄第一至五章 58 筆關卡配置，另有遠征、個人副本、每日王候選與無限之塔，共 96 筆。可查 410 種怪物與機關（含 178 種 BOSS）、392 張原卡與 1 張補償卡。卡片詳情可切換等級，查看屬性、特效、套裝及來源。

試試從[深淵之湖](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#stages/c2_abyss)查水晶龍的闖入時間，或查[獸人英雄卡片](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#cards/4143)的章節與副本版本。實際個人掉率未核實的欄位標「待確認」。

[收錄範圍與判讀](docs/ATLAS.md) · [世界圖鑑 JSON](site/world.json) · [109 則繁中版本摘要](docs/GAME_UPDATES.md)

## 職業技能與試算

**[技能輸出與升級效益試算](https://hsu098.github.io/Ro_Hans_Viewer/skills.html)** · [職業技能圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#library) · [BOSS 卡片](https://hsu098.github.io/Ro_Hans_Viewer/) · [部署狀態](https://github.com/HSU098/Ro_Hans_Viewer/actions/workflows/pages.yml)

依 [HANS 遊戲](https://ro.hans-webgametw.com/) V0.28.42 公開資料，收錄 40 個職業 ID、246 招技能的基礎冷卻和詠唱。其中 129 招提供一般強化牌條件試算。可手動輸入輸出占比或傷害，比較同一基準下的兩個方案。2026-12-22 核對。

### 如何使用

1. 從圖鑑打開[狂擊](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#skill-bash)、[火箭術](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#skill-firebolt)或[二連矢](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#skill-double_strafe)。依目前加成和選到的強化牌修改條件，帶入 A 或 B。
2. 填寫各招原有的有效傷害占比。若想知道每秒傷害增加多少，再填同一場的總有效傷害和秒數。只看對王時，所有輸入值都要換成對王資料。
3. 示範數字只供教學。試算不讀取戰報，伺服器動態修正與真實戰果待確認。離線可開啟 `site/skills.html`。

[技能核對範圍](docs/SKILLS.md) · [公式與職業係數](docs/COMBAT.md) · [技能 JSON](site/skills.json)

## 王卡圖鑑

[首批十張核對紀錄](docs/VERIFICATION.md) · [CSV](site/cards.csv) · [JSON](site/cards.json) · [維護計畫](docs/PLAN.md) · [GitHub Pages 發布指南](docs/GITHUB_PAGES.md)

[王卡首頁](https://hsu098.github.io/Ro_Hans_Viewer/) 與世界圖鑑共用 HANS V0.28.42 的卡冊資料。共 199 張王卡，含 60 張 MVP、10 張隱藏王及 129 張小王卡。卡冊分類與實際取得條件分開。英雄、節慶與副本來源見各卡詳情，個人掉率待確認。

## 規劃與歷史公告

[全站規劃與技能效益算法](docs/VIEWER_DESIGN.md) · [遊戲版本紀錄｜V0.5.0 至 V0.28.42](docs/GAME_UPDATES.md)

`docs/PREVIEW.html` 是第一版設計留存，包含關卡與版本搜尋示範。最新技能資料和試算以 `site/skills.html` 為準。

## 王卡查詢與收藏

1. 使用手機或電腦開啟線上圖鑑。也可[下載專案](https://github.com/HSU098/Ro_Hans_Viewer/archive/refs/heads/main.zip)並解壓縮，直接開啟 `site/index.html`。
2. 輸入「護盾」、「水晶龍」或「深淵」，也可以空白分隔多個詞。搜尋同時比對屬性、特效、頭目、關卡、章節、部位及卡片 ID。
3. 用下拉選單組合章節、分類、部位與效果。選取卡片查看完整效果和來源備註。按星號加入本機收藏，換裝置時不會同步。
4. 從線上版的卡片明細複製連結。離線檔案開啟時改為複製卡片文字。CSV 與 JSON 下載都包含完整王卡清單。
5. 圖像可切換為透明怪物、原卡圖或純文字。怪物待機格保留原生透明區域，卡片插畫保留原有背景。
6. 三頁都有淺色與深色背景切換按鈕。首次依系統設定顯示，切換後在本機保留偏好。

## 維護

使用 Node.js 24，網站無須安裝套件。檢查目前遊戲來源版本時另需 curl。更新 `site/world.json`、`docs/GAME_UPDATES.md` 或 `site/skills.json` 後，先產生三頁的內嵌資料與王卡 JSON 與 CSV，再跑測試。

```sh
node tools/build.mjs
node --test tests/*.test.mjs
```

可選用 `node tools/check-source.mjs` 檢查同站三個公開檔案的版本指紋。它只比對來源，不自動修改卡片。搜尋與文字可離線使用。可直接開啟 `site/atlas.html`。

## 使用範圍

玩家自製的非官方查詢工具。頁首示意插畫為 AI 生成。王卡及世界圖鑑的卡圖、怪物待機格由支援無憑證嵌入的瀏覽器按需從 HANS 公開素材載入，Git 只收錄圖檔索引、尺寸和座標。遊戲相關名稱與圖片權利屬各權利人。更正資料時請提供遊戲版號、卡片 ID 和可公開的遊戲內依據，不要提供帳號、聊天或私人畫面。
