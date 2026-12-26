# ClaimCountry 點數與戰況

在 [ClaimCountry](https://claimcountry.world/) 畫面正上方顯示剩餘點數、最近一次變化和本次連線的淨變化。被攻擊的領土依控制度由低到高排列。腳本只讀取資料，不會自動點擊或防守。

[安裝最新版](https://raw.githubusercontent.com/win30221/claimcountry/main/ClaimCountry.user.js) · [封包筆記](docs/packets.md) · [查看原始碼](ClaimCountry.user.js)

## 安裝

1. 安裝 [Tampermonkey](https://www.tampermonkey.net/)，確認瀏覽器允許執行使用者腳本。
2. 停用舊版點數與戰況腳本，避免同時出現多個面板。
3. 點選上方「安裝最新版」，在 Tampermonkey 確認安裝。若瀏覽器只顯示文字，可將完整內容貼到新腳本並儲存。
4. 重新整理遊戲。面板收到玩家資料後會顯示點數，收到戰況更新後會自動排列領土。

## 直接安裝與更新

最新版連結指向 main 分支的原始 .user.js 檔。Tampermonkey 辨識腳本標頭後會顯示安裝或更新畫面。v1.4 起，@updateURL 用來讀取版本，@downloadURL 指向完整腳本。發行新版時維持網址並提高 @version。檢查時間取決於 Tampermonkey 設定。若已手動貼過舊版，請先從最新版連結更新一次，確認只啟用一份腳本。

## 面板狀態

- **被攻擊中** 依遊戲主程式的名單規則即時計算，無須開啟遊戲彈窗。己方控制且有點擊者或控制度低於 30% 的領土，以及失守本土，都會列入。
- **點擊人數** 是領土上的 clickers，可能包含防守方。控制度按原值從低到高排序，同值時本土優先。
- **等待國碼對照表** 表示尚未取得與領土數量相符的地圖或國碼模組。
- **已斷線** 表示目前顯示的是最後收到的點數。重連後淨變化重新計算。

## 歷史版本

下列連結指向各版本的固定提交，請擇一安裝。

| 版本 | 功能 |
| --- | --- |
| [v1.0](https://raw.githubusercontent.com/win30221/claimcountry/7edc0f4b0edc88c6643f77dacfc9a7653efd530c39137ada558a27ed7b0b7655/ClaimCountry.user.js) | 即時剩餘點數、最近變化與連線淨變化 |
| [v1.1](https://raw.githubusercontent.com/win30221/claimcountry/eaff498c96398630de37b441aa7b2142ec621eff9ac9baf43ee6b8c3d3a0aed4/ClaimCountry.user.js) | 中文國名與控制度排序，依早期功能重建，使用固定國碼表 |
| [v1.2](https://raw.githubusercontent.com/win30221/claimcountry/d51b8af2bfbe44aed7f1a6f8c6c8f5ff74f654fe44e3189a36c99416977a030f/ClaimCountry.user.js) | 從已載入的地圖動態產生國碼對照 |
| [v1.3](https://raw.githubusercontent.com/win30221/claimcountry/8b9a297589fa6ef4dd816897ab62daeba03850d5d8b4aa6ea5b04dfcd2d77ae5/ClaimCountry.user.js) | 優先讀取遊戲快取中的國碼順序，加入國旗與控制度顏色 |
| [v1.4](https://raw.githubusercontent.com/win30221/claimcountry/84a46b7411928b8b06afbeb3b2116c16e59626cad20ba5991538a0e786ddc893/ClaimCountry.user.js) | 診斷版，加入畫面清單核對、空清單備援與來源顯示 |
| [v1.5](https://raw.githubusercontent.com/win30221/claimcountry/276d4e94eddcde2d7afcdac578d6d01b1b25aa247e71e46004563ed795fc8f5f/ClaimCountry.user.js) | 不開啟遊戲視窗也能顯示領土、點擊人數與控制度 |

## 驗證範圍

v1.0 點數已在遊戲中核對。v1.5 依 app-CZiVe9F7.js 的清單條件實作，已離線測試四欄更新、失守本土、30% 邊界、局部更新、快照與斷線。仍需核對實際遊戲的即時顯示。詳見[封包筆記](docs/packets.md)。
