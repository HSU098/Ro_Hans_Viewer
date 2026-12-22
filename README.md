# RO 倖存者・HANS 玩家圖鑑

**[世界圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/)** · **[王卡圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/boss.html)** · **[卡片套裝](https://hsu098.github.io/Ro_Hans_Viewer/sets.html)** · **[職業技能](https://hsu098.github.io/Ro_Hans_Viewer/skills.html)** · **[裝備圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/equipment.html)** · **[版本記錄](https://hsu098.github.io/Ro_Hans_Viewer/updates.html)**

首頁預設開啟世界圖鑑。手機與電腦都可從頁首切換六個頁面，並選擇淺色或深色背景。首次依系統設定顯示，之後沿用本機偏好。六頁共用書本圖示，方便在瀏覽器分頁與書籤中辨認。舊版王卡搜尋、篩選與單卡連結仍會開啟王卡圖鑑。

在同一個瀏覽器分頁內切換時，第一次使用各頁才會讀取所需內容。再切回來會保留篩選、頁碼、捲動位置，以及職業技能裡的配點和試算輸入。世界圖鑑的關卡、怪物、BOSS 和卡片也各自保留進度。點目前所在的主選單項目可回到頁首。

這些暫存只適用於透過 HTTP 或 HTTPS 開啟的同一個分頁。重新整理或關閉分頁前，請先保留重要的試算數值。直接開啟下載的 HTML 檔仍可使用各頁原有功能，跨頁時會重新載入。

## V0.29.0 無際篇章・其一

[75 個新卡號逐筆核對](docs/V0.29.0.md) · [五區關卡](site/atlas.html#stages?chapter=6) · [五區卡片](site/atlas.html#cards?chapter=6)

公告提到 59 張新卡。依登錄資料，35 張一般卡、11 張一般小王卡與 13 張 MVP 卡共 59 張。另有 10 張特殊機制卡、5 張隱藏王卡和 1 張世界王卡。此分組可解釋差額，公告實際採用的計數方式待確認。勾選「無際篇章」可展開五區篩選。

## 世界圖鑑

**[關卡與掉落](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html)** · [怪物](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#monsters) · [BOSS](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#bosses) · [卡片與升級](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#cards)

核對 HANS V0.29.0，收錄第一至五章 58 筆關卡配置、無際篇章 5 區 13 關，另有遠征、個人副本、每日王候選與無限之塔，共 109 筆。可查 500 筆怪物與機關（含 215 筆 BOSS）、467 張原卡與 1 張補償卡。卡片詳情可切換等級，查看屬性、特效、套裝及來源。

試試從[深淵之湖](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#stages/c2_abyss)查水晶龍的闖入時間，或查[獸人英雄卡片](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#cards/4143)的章節與副本版本。實際個人掉率未核實的欄位標「待確認」。

[收錄範圍與判讀](docs/ATLAS.md) · [世界圖鑑 JSON](site/world.json)

## 王卡圖鑑

[王卡圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/boss.html)與世界圖鑑共用 HANS V0.29.0 的卡冊資料。共 239 張王卡，含 74 張 MVP、15 張隱藏王及 150 張小王卡。卡冊分類與實際取得條件分開。英雄、節慶與副本來源見各卡詳情，個人掉率待確認。

1. 輸入「護盾」、「水晶龍」或「深淵」，也可以空白分隔多個詞。搜尋同時比對屬性、特效、頭目、關卡、章節、部位及卡片 ID。
2. 世界圖鑑的「卡片」與王卡圖鑑都可勾選章節、分類、部位與效果。同一列符合任一項即可，不同列須同時符合。按該列「全部」即可清除該列條件。
3. 兩頁的格狀檢視將傷害類加成排在前面，金色代表傷害類、綠色代表其他加成、紅色代表負值。按「收合篩選」可保留條件並騰出畫面。點卡片或切換清單檢視可看完整效果與掉落關卡，按星號可加入本機收藏。
4. 從線上版的卡片明細複製連結。離線開啟時改為複製卡片文字。CSV 與 JSON 都包含完整王卡清單。

[首批十張核對紀錄](docs/VERIFICATION.md) · [王卡 CSV](site/cards.csv) · [王卡 JSON](site/cards.json)

## 卡片改版紀錄

世界圖鑑和王卡圖鑑的卡片詳情都可查詢改版日期、版本、前後數值及增減量。選定卡級會先顯示同級比較，其餘等級可在該版本展開。插卡倍率、合成等通用條件獨立列在「適用的共通規則」。

- [變異的闇●劍士卡片](site/atlas.html#cards/4352)的原卡最大 HP 加成係數從 0.4 倍升至 1 倍。這是公式中的係數，整體傷害仍取決於角色 HP 加成。
- [英雄・監視者卡片](site/atlas.html#cards/4640)分列砲台公式變更與近戰、魔法、遠程 GS 推算值。
- [波利卡片](site/atlas.html#cards/4001)可展開共通規則，查看 V0.18.3 的改⁵+2 至 +5 倍率調整。

完整逐階比較以 V0.28.42 為基準。更早的紀錄限於 HANS 公開公告能確認的內容。未載明的舊值標示「待確認」。[歷史資料與後續比對方式](docs/ATLAS.md#卡片改版紀錄)

## 卡片套裝

[卡片套裝](site/sets.html)收錄 17 套多卡套裝、10 組具名雙卡及 5 組無際隱藏王配對。可依名稱、卡號、效果、部位或來源查找，從兩個圖鑑的單卡詳情也可直接前往試配。勾選卡片會即時顯示尚缺件數，雙卡可切換主卡等級。

## 裝備圖鑑

[裝備圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/equipment.html)收錄 900 件裝備，支援部位、章節、來源及裝備類型篩選。可用名稱、編號、怪物或關卡搜尋，例如輸入 `#1104` 精確查詢圓月刀。點選裝備可查看基礎能力、候選怪物與遠征副本裝備池，並連回世界圖鑑。

本版增加 54 件裝備。可比對無際武器的原始屬性、鍛造、區域套裝與頭飾等來源。

[裝備資料](site/equipment.json) · [來源與數值說明](docs/ATLAS.md#裝備圖鑑)

## 切換周目、副本難度與 GS 排序

| 依 GS 由高到低 | 世界圖鑑 | 王卡圖鑑 |
| --- | --- | --- |
| 六周目 | [所有卡片](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#cards?lap=6&sort=gs-desc) | [所有王卡](https://hsu098.github.io/Ro_Hans_Viewer/boss.html?lap=6&sort=gs-desc) |
| 地獄 V | [只看副本卡](https://hsu098.github.io/Ro_Hans_Viewer/atlas.html#cards?categories=副本卡&difficulty=hell5&sort=gs-desc) | [只看副本王卡](https://hsu098.github.io/Ro_Hans_Viewer/boss.html?categories=副本卡&difficulty=hell5&sort=gs-desc) |

世界圖鑑的「卡片」與王卡圖鑑共用同一套格狀與清單檢視。「我的收藏」旁有一般周目、副本難度、GS 類型與排序四個下拉方塊，顯示目前值。收合上方篩選後仍可使用，手機版排在收藏與檢視按鈕下方。兩頁共用本機收藏、周目、難度與 GS 類型。世界圖鑑的卡片詳情可單獨比較各階級。

1. 分類選「全部」時，同時顯示一般周目與副本難度。只選一般 BOSS 卡等非副本分類時只顯示周目。選「六周目」可查看改⁵ 的屬性、效果和單卡戰力（GS）。
2. 只勾選「副本卡」時只顯示副本難度，可選惡夢或地獄 I～V。勾選副本卡時若尚未指定難度，先顯示惡夢。混選副本卡與其他分類時，兩個方塊都會顯示，副本卡依難度計算，其餘卡片依周目計算。
3. 兩頁預設按 GS 由高到低排列，重設後也會回到這個順序。「GS 類型」可選全部、近戰、魔法、遠程。選「全部」時顯示三類的分數範圍，依最高值排序。選定類型時直接按該類分數排序。由高到低及由低到高都把「待確認」排在最後。
4. 開啟世界圖鑑的卡片詳情，可單獨比較其他階級。獸人英雄同時有周目與副本版本，指定副本難度後優先顯示該難度。六周目 GS 為 118，惡夢為 378，地獄 V 為 1,008。

未指定副本難度時，468 張卡片中有 452 張可切換至六周目，另 14 張副本卡、1 張世界王新卡及 1 張補償卡保留原值並標明例外。王卡 CSV 與 JSON 下載檔固定列出原卡數值。GS 依 HANS V0.29.0 公開公式推算，角色換卡後的實際戰力和傷害增幅仍待實測。

## 職業技能與試算

**[技能天賦樹配點](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#talents)** · [輸出與升級效益試算](https://hsu098.github.io/Ro_Hans_Viewer/skills.html) · [技能圖鑑](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#library)

天賦樹可選擇 16 個三轉職業。各轉點數固定，選「大主教」可分別配置服事 50 點、祭司 50 點、大主教 70 點。桌機可並排比較各轉，手機可切換單棵樹或展開全轉總覽。支線隨加點從虛線改為實線，顯示比例可在 75% 至 130% 間調整。

按技能下方的「−」「＋」直接配點，點圖示可查看效果或點滿。復原和重置各轉獨立。按「複製整條配點」可分享各轉的分支和配點。輸出試算保留 40 個職業。

可用[劍士進階狂擊 5 點示例](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#talents?v=0.29.0&job=swordsman&branch=0&lv=50&p=0.2.5)試操作。切回「輸出試算」，狂擊會帶入傷害 +30%。原占比若為 40%，選「配點前數據」會得到配點後占比 46.43%。實戰數字若已有這套配點，請選「已含天賦」，避免重複加算。

### [單次技能傷害](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#calculator)

1. 選職業，按「調整配點」設定天賦。點選天賦可查看加強哪一招、目前加成及下一點的變化。未學的技能會提示先配點。
2. 填入配點前的面板 ATK 或 MATK、暴擊率與暴傷倍率，選一招技能。預設對一般單體，選「指定頭目」後可切換關卡及頭目階段。
3. 「一般傷害」和「爆擊傷害」各列單段及全中總傷害。兩欄分別假設整次施放都未爆擊、全部爆擊，系統自動計入增發天賦。隨階級增加發數的技能，請填入尚未計入天賦的每目標發數。
4. 需要時再展開「屬性配點」設定 0～15 次轉生及基本等級 1～99。套用六圍時只填額外攻擊力。
5. 展開「選擇裝備」，選部位與裝備名稱，再調整階級、品質、精煉、升星與孔數。收錄 900 件裝備，依職業與部位篩選，會檢查 24 組裝備套裝。切換戰鬥模式時，主戰場、世界王與 PvP 保留套裝能力值，不觸發無際四件套區域機制，無際裝備的周目額外加成減半。
6. 展開「卡片與套裝」，可從 468 張卡中按套裝、分類、部位或卡號挑選。支援 4,428 種卡級組合。常駐屬性自動套用，17 套多卡與 15 組雙卡會依所選成員即時判斷。勾選「限已穿裝備的孔位」可排除放不下的卡。時限增傷只在勾選相應條件後計入。手填面板應排除已選裝備、卡片與天賦。
7. 「計算明細與 DPS」另列含雙重施放的長期估算。「進階試算」可輸入戰報的傷害或占比，比較 A、B 兩招的升級效益。
8. 選無際篇章的關卡與頭目，依技能與武器屬性套用相剋。31 位頭目有 20 位可自動帶入屬性，其餘 11 位顯示「待確認」，可自行指定。試算只列單次技能的一般與爆擊、單段與全中傷害。

[天賦效果核對表](docs/TALENT_EFFECTS.md) · [角色配點與對王公式](docs/COMBAT.md) · [資料範圍](docs/SKILLS.md)。配點僅供模擬，無須登入或操作遊戲角色。

依 [HANS 遊戲](https://ro.hans-webgametw.com/) V0.29.0 公開資料，收錄 40 個職業 ID、246 招技能的基礎冷卻和詠唱。其中 129 招提供一般強化牌條件試算。可手動輸入輸出占比或傷害，比較同一基準下的兩個方案。2026-12-22 核對。

### 如何使用

1. 從圖鑑打開[狂擊](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#skill-bash)、[火箭術](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#skill-firebolt)或[二連矢](https://hsu098.github.io/Ro_Hans_Viewer/skills.html#skill-double_strafe)。依目前加成和選到的強化牌修改條件，帶入 A 或 B。
2. 填寫各招原有的有效傷害占比。若想知道每秒傷害增加多少，再填同一場的總有效傷害和秒數。只看對王時，所有輸入值都要換成對王資料。
3. 示範數字只供教學。試算不讀取戰報，伺服器動態修正與真實戰果待確認。離線可開啟 `site/skills.html`。

[技能核對範圍](docs/SKILLS.md) · [公式與職業係數](docs/COMBAT.md) · [技能 JSON](site/skills.json)

## 版本記錄

[版本記錄](https://hsu098.github.io/Ro_Hans_Viewer/updates.html)收錄 V0.5.0 至 V0.29.0 的 110 則繁中公告摘要，另列 1 筆同版修正。可搜尋版號或關鍵字，依類型篩選更新、預告與同版修正。舊版世界圖鑑的 `#news` 書籤會轉到這個獨立頁面。也可在 GitHub 閱讀[完整摘要表](docs/GAME_UPDATES.md)。

## 圖片與離線查詢

不用開啟遊戲或登入。兩個圖鑑的卡片清單與詳情都顯示原卡圖，保留插畫背景。「大神官卡片・漢斯先生的禮物」與「墮落大神官 悉潘卡片」共用插畫，數值仍依補償卡計算。世界圖鑑的關卡、怪物及 BOSS 頁仍顯示怪物圖，取消勾選「載入本頁圖像」即可隱藏清單縮圖。

線上版在支援快取的瀏覽器中依可用空間共用最多 128 份圖片快取，無法估算容量時最多 48 份，包含卡圖、怪物圖集、裝備圖片、技能與天賦圖示。再次查看已快取的圖時，不必重新向 HANS 下載。首次載入、快取被清除或替換後，仍需連線讀取 HANS 公開圖片。讀圖不傳送 Cookie 或登入憑證。

也可[下載專案](https://github.com/HSU098/Ro_Hans_Viewer/archive/refs/heads/main.zip)並解壓縮。直接開啟 `site/atlas.html`、`site/boss.html`、`site/sets.html`、`site/equipment.html`、`site/skills.html` 或 `site/updates.html` 即可離線查文字與試算。專案未附 HANS 圖檔，離線時圖片可能無法顯示。

## 網站規劃

[全站規劃與技能效益算法](docs/VIEWER_DESIGN.md)

`docs/PREVIEW.html` 是第一版設計留存，包含關卡與版本搜尋示範。最新技能資料和試算以 `site/skills.html` 為準。

## 維護

[維護計畫](docs/PLAN.md) · [GitHub Pages 發布指南](docs/GITHUB_PAGES.md) · [部署狀態](https://github.com/HSU098/Ro_Hans_Viewer/actions/workflows/pages.yml)

使用 Node.js 24，網站無須安裝套件。檢查目前遊戲來源版本時另需 curl。更新 `site/world.json`、`site/equipment.json`、`docs/GAME_UPDATES.md`、`site/talents.json` 或 `site/skills.json` 後，先執行 `node tools/card-history.mjs` 檢查卡片差異。若有異動，依[卡片歷史維護流程](docs/ATLAS.md#維護卡片歷史)登錄，再建置網站及王卡 JSON、CSV 並執行測試。

```sh
node tools/build.mjs
node --test tests/*.test.mjs
```

可選用 `node tools/check-source.mjs` 比對遊戲公告、同站三個公開檔案的版本指紋、無際關卡與套裝限制說明。工具也核對 467 張原卡的素材路徑、75 個新卡號的繁中名稱，以及馬來亞補齊的 16 張 PNG 圖片格式、校驗值與尺寸。僅匿名讀取公開資源，檢查結果不會覆寫本機資料。

## 使用範圍

玩家自製的非官方查詢工具。頁首示意插畫為 AI 生成。遊戲相關名稱與圖片權利屬各權利人。更正資料時請提供遊戲版號、卡片 ID 和可公開的遊戲內依據，不要提供帳號、聊天或私人畫面。
