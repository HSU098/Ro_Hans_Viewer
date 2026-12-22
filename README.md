# RO 倖存者・HANS 玩家圖鑑

**[世界圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/)** · **[王卡圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/boss.html)** · **[技能試算](https://hsu098.github.io/Ro_Hans_Viewer/skills.html)**

首頁預設開啟世界圖鑑。手機與電腦都可從頁首切換三個頁面，並選擇淺色或深色背景。首次依系統設定顯示，之後沿用本機偏好。舊版王卡搜尋、篩選與單卡連結仍會開啟王卡圖鑑。

## 世界圖鑑

**[關卡與掉落](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html)** · [怪物](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#monsters) · [BOSS](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#bosses) · [卡片與升級](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#cards) · [版本紀錄](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#news)

核對 HANS V0.28.42，收錄第一至五章 58 筆關卡配置，另有遠征、個人副本、每日王候選與無限之塔，共 96 筆。可查 410 種怪物與機關（含 178 種 BOSS）、392 張原卡與 1 張補償卡。卡片詳情可切換等級，查看屬性、特效、套裝及來源。

試試從[深淵之湖](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#stages/c2_abyss)查水晶龍的闖入時間，或查[獸人英雄卡片](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#cards/4143)的章節與副本版本。實際個人掉率未核實的欄位標「待確認」。

[收錄範圍與判讀](docs/ATLAS.md) · [世界圖鑑 JSON](site/world.json) · [109 則繁中版本摘要](docs/GAME_UPDATES.md)

## 王卡圖鑑

[王卡圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/boss.html)與世界圖鑑共用 HANS V0.28.42 的卡冊資料。共 199 張王卡，含 60 張 MVP、10 張隱藏王及 129 張小王卡。卡冊分類與實際取得條件分開。英雄、節慶與副本來源見各卡詳情，個人掉率待確認。

1. 輸入「護盾」、「水晶龍」或「深淵」，也可以空白分隔多個詞。搜尋同時比對屬性、特效、頭目、關卡、章節、部位及卡片 ID。
2. 用下拉選單組合章節、分類、部位與效果。選取卡片查看完整效果和來源備註。按星號加入本機收藏，換裝置時不會同步。
3. 從線上版的卡片明細複製連結。離線開啟時改為複製卡片文字。CSV 與 JSON 都包含完整王卡清單。

[首批十張核對紀錄](docs/VERIFICATION.md) · [王卡 CSV](site/cards.csv) · [王卡 JSON](site/cards.json)

### 如何看單卡 GS

世界圖鑑和王卡圖鑑都可查看單張卡片的戰力（GS）。選擇 40 個職業之一，查看該職業所屬的近戰、遠程或魔法分數。也可查看三組分數的最低值到最高值。王卡清單與下載檔列出原卡 GS，想比較不同階級可到世界圖鑑切換卡片等級。

GS 依 HANS V0.28.42 公開公式推算，只用來比較單卡。角色換卡後的實際戰力和傷害增幅仍待實測。

## 職業技能與試算

**[技能輸出與升級效益試算](https://hsu098.github.io/Ro_Hans_Viewer/skills.html)** · [職業技能圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#library)

依 [HANS 遊戲](https://ro.hans-webgametw.com/) V0.28.42 公開資料，收錄 40 個職業 ID、246 招技能的基礎冷卻和詠唱。其中 129 招提供一般強化牌條件試算。可手動輸入輸出占比或傷害，比較同一基準下的兩個方案。2026-12-22 核對。

### 如何使用

1. 從圖鑑打開[狂擊](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#skill-bash)、[火箭術](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#skill-firebolt)或[二連矢](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#skill-double_strafe)。依目前加成和選到的強化牌修改條件，帶入 A 或 B。
2. 填寫各招原有的有效傷害占比。若想知道每秒傷害增加多少，再填同一場的總有效傷害和秒數。只看對王時，所有輸入值都要換成對王資料。
3. 示範數字只供教學。試算不讀取戰報，伺服器動態修正與真實戰果待確認。離線可開啟 `site/skills.html`。

[技能核對範圍](docs/SKILLS.md) · [公式與職業係數](docs/COMBAT.md) · [技能 JSON](site/skills.json)

## 圖片與離線查詢

不用開啟遊戲或登入。世界圖鑑在開啟詳情或勾選「載入本頁圖像」時才載入圖片。王卡圖鑑可選「透明怪物」、「原卡圖」或「純文字」，瀏覽器會記住這項偏好。怪物待機圖保留原生透明區域，卡片插畫保留原有背景。

線上版在支援快取的瀏覽器中最多保留 48 份卡圖與怪物圖集，兩個圖鑑共用。再次查看已快取的圖時，不必重新向 HANS 下載。首次載入、快取被清除或替換後，仍需連線讀取 HANS 公開圖片。讀圖不傳送 Cookie 或登入憑證。

也可[下載專案](https://github.com/HSU098/Ro_Hans_Viewer/archive/refs/heads/main.zip)並解壓縮。直接開啟 `site/atlas.html`、`site/boss.html` 或 `site/skills.html` 即可離線查文字與試算。專案未附 HANS 圖檔，離線時圖片可能無法顯示。

## 規劃與歷史公告

[全站規劃與技能效益算法](docs/VIEWER_DESIGN.md) · [遊戲版本紀錄｜V0.5.0 至 V0.28.42](docs/GAME_UPDATES.md)

`docs/PREVIEW.html` 是第一版設計留存，包含關卡與版本搜尋示範。最新技能資料和試算以 `site/skills.html` 為準。

## 維護

[維護計畫](docs/PLAN.md) · [GitHub Pages 發布指南](docs/GITHUB_PAGES.md) · [部署狀態](https://github.com/HSU098/Ro_Hans_Viewer/actions/workflows/pages.yml)

使用 Node.js 24，網站無須安裝套件。檢查目前遊戲來源版本時另需 curl。更新 `site/world.json`、`docs/GAME_UPDATES.md` 或 `site/skills.json` 後，先產生三頁的內嵌資料與王卡 JSON 與 CSV，再跑測試。

```sh
node tools/build.mjs
node --test tests/*.test.mjs
```

可選用 `node tools/check-source.mjs` 檢查同站三個公開檔案的版本指紋。它只比對來源，不自動修改卡片。

## 使用範圍

玩家自製的非官方查詢工具。頁首示意插畫為 AI 生成。遊戲相關名稱與圖片權利屬各權利人。更正資料時請提供遊戲版號、卡片 ID 和可公開的遊戲內依據，不要提供帳號、聊天或私人畫面。
