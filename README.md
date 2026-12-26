# ClaimCountry 點數與戰況

在 [ClaimCountry](https://claimcountry.world/) 畫面正上方顯示剩餘點數、最近一次變化和本次連線的淨變化。被攻擊的領土依控制度由低到高排列。預設只監看。v1.7 可手動啟用自動防守，會消耗遊戲點數。

[安裝最新版](https://raw.githubusercontent.com/win30221/claimcountry/main/ClaimCountry.user.js) · [封包筆記](docs/packets.md) · [查看原始碼](ClaimCountry.user.js)

## 安裝

1. 安裝 [Tampermonkey](https://www.tampermonkey.net/)，確認瀏覽器允許執行使用者腳本。
2. 停用舊版點數與戰況腳本，避免同時出現多個面板。
3. 點選上方「安裝最新版」，在 Tampermonkey 確認安裝。若瀏覽器只顯示文字，可將完整內容貼到新腳本並儲存。
4. 重新整理遊戲。面板收到玩家資料後會顯示點數，收到戰況更新後會自動排列領土。

## 自動防守（v1.7 WebSocket 測試版）

遊戲的說明提到會偵測並停止自動點擊，使用可能觸發限制。只想監看時，保持「僅監看」即可。

1. 選擇台灣勢力，重新整理後保持分頁可見。請只在一個分頁啟用。
2. 設定「補到」目標（1–100%，預設 99%），按「啟動防守」並確認。瀏覽器會記住目標值，每次重新整理都要重新啟動。
3. 先選受攻擊清單中台灣控制且低於目標的領土，控制度最低者優先。腳本直接沿用遊戲連線，不會打開清單、移動地圖或模擬按鍵。已失守的本土仍列在監看清單，但不會自動奪回。
4. 鎖定同一領土直到達到目標。每次操作至少相隔一秒，等待對應的 me.ack、點數減少及該領土更新。保留點數為 0，耗盡後待命，收到回補且允許操作時繼續。
5. 按「停止」、Esc、切換分頁或手動操作遊戲都會停止。已送出的操作無法撤回。遇到目標不符、領土易主、遊戲鎖定、連線中斷或超過六秒未確認時，也會停止。請先檢查原因。

**切回手動操作前請停止並重新整理。** 遊戲自行維護點擊序號，腳本不改寫遊戲手動送出的訊息。混用會造成序號重複。若顯示「等待戰線資料 myfr」，代表尚未取得本土以外的防守限制。遊戲可能拒絕操作或限制帳號。

## 直接安裝與更新

最新版連結指向 main 分支的原始 .user.js 檔。Tampermonkey 辨識腳本標頭後會顯示安裝或更新畫面。v1.4 起，@updateURL 用來讀取版本，@downloadURL 指向完整腳本。發行新版時維持網址並提高 @version。檢查時間取決於 Tampermonkey 設定。若已手動貼過舊版，請先從最新版連結更新一次，確認只啟用一份腳本。

## 面板狀態

- **被攻擊中** 依遊戲主程式的名單規則即時計算，無須開啟遊戲彈窗。己方控制且有點擊者或控制度低於 30% 的領土，以及失守本土，都會列入。
- v1.6 隱藏點擊人數，仍使用該欄判斷清單。控制度按原值從低到高排序，同值時本土優先。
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
| [v1.6](https://raw.githubusercontent.com/win30221/claimcountry/56dfd70f7e2b76664cfc4ad9b7b80e13e370e25f776ab22c76c953c3f41bd7ed/ClaimCountry.user.js) | 隱藏點擊人數，支援手動啟用防守與可調整目標 |
| [v1.7](https://raw.githubusercontent.com/win30221/claimcountry/012a83322f9aaf12e2df1c1e485773872d5929dcb86219fe4bf7f614041a3c30/ClaimCountry.user.js) | 透過原有 WebSocket 操作，不開清單或跳轉地圖 |

## 驗證範圍

v1.0 點數已在遊戲中核對。v1.5 依 app-CZiVe9F7.js 的清單條件實作，已離線測試四欄更新、失守本土、30% 邊界、局部更新、快照與斷線。v1.6 以模擬介面測試選取、鎖定、切換目標、回補與停止條件。v1.7 使用模擬 WebSocket 測試操作確認、換目標、限制與停止條件，未在真實伺服器驗證自動操作。詳見[封包筆記](docs/packets.md)。
