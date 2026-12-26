# ClaimCountry 點數與戰況

在 [ClaimCountry](https://claimcountry.world/) 畫面正上方顯示剩餘點數、最近一次變化和本次連線的淨變化。被攻擊的領土依控制度由低到高排列。預設只監看。v1.10 可手動啟用自動防守，會消耗遊戲點數。

[安裝最新版](https://raw.githubusercontent.com/win30221/claimcountry/main/ClaimCountry.user.js) · [封包筆記](docs/packets.md) · [查看原始碼](ClaimCountry.user.js)

## 安裝

1. 安裝 [Tampermonkey](https://www.tampermonkey.net/)，確認瀏覽器允許執行使用者腳本。
2. 停用舊版點數與戰況腳本，避免同時出現多個面板。
3. 點選上方「安裝最新版」，在 Tampermonkey 確認安裝。若瀏覽器只顯示文字，可將完整內容貼到新腳本並儲存。
4. 重新整理遊戲。面板收到玩家資料後會顯示點數，收到戰況更新後會自動排列領土。

## 自動防守（v1.10 WebSocket 測試版）

遊戲的說明提到會偵測並停止自動點擊，使用可能觸發限制。只想監看時，保持「僅監看」即可。

1. 選擇台灣勢力，重新整理後啟動防守，切換分頁仍會繼續消耗點數。請只在一個分頁啟用。
2. 設定「補到」目標（1–100%，預設 99%），按「啟動防守」並確認。瀏覽器會記住目標值，每次重新整理都要重新啟動。
3. 先選受攻擊清單中台灣控制且低於目標的領土，控制度最低者優先。腳本直接沿用遊戲連線，不會打開清單、移動地圖或模擬按鍵。已失守的本土仍列在監看清單，但不會自動奪回。
4. 用滑桿或輸入框調整「防守間隔」，可設 100–500 毫秒（ms），預設 100 毫秒，舊設定超過 500 會調整為 500，設定會保留。若遊戲限制每秒 8 次，最短為 125 ms。每次還要等伺服器確認扣點及領土更新，實際間隔可能更長。
5. 鎖定同一領土直到達標或易主。按「收合」可保留點數、狀態和停止鍵，防守繼續運作。展開「各國防守統計」查看每國自動送出次數，由多到少排列，沒有 50 筆上限。重新整理同一分頁會保留統計。清除各國統計不影響上方總數。
6. 沒有目標、點數耗盡或遊戲休息時會待命，條件恢復後繼續。短暫斷線時若沒有未確認操作，重連並同步後可繼續。超過六秒未確認會暫停等候，不重送。
7. 按「停止」或 Esc 可關閉防守。已送出的操作無法撤回。重新整理、遇到驗證或遊戲拒絕、序號不同步、帶著未確認操作斷線時，需要檢查狀態並手動重啟。

**切回手動操作前請停止並重新整理。** 遊戲自行維護點擊序號，腳本不改寫遊戲手動送出的訊息。混用會造成序號重複。若顯示「等待戰線資料 myfr」，代表尚未取得本土以外的防守限制。遊戲可能拒絕操作或限制帳號。

## 直接安裝與更新

最新版連結指向 main 分支的原始 .user.js 檔。Tampermonkey 辨識腳本標頭後會顯示安裝或更新畫面。v1.4 起，@updateURL 用來讀取版本，@downloadURL 指向完整腳本。發行新版時維持網址並提高 @version。檢查時間取決於 Tampermonkey 設定。若已手動貼過舊版，請先從最新版連結更新一次，確認只啟用一份腳本。

## 背景防守與次數

v1.9 切換分頁後仍會防守。Chrome 可能降低背景執行頻率或凍結分頁，電腦休眠時無法運作。關閉或重新整理頁面後要重新啟動防守。

收合後仍會顯示「自動送出」和「已確認扣點」。前者只計腳本送出的次數，後者需收到相符的序號且點數下降。兩者的差額可能仍在等待回覆。這些數字從 v1.9 起按分頁累計，重新整理和清除各國統計都會保留，不受 50 筆上限影響。

升級時只匯入舊版仍保留且確認扣點的紀錄，無法還原較早的國別明細。因此各國加總可能低於上方總數。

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
| [v1.8](https://raw.githubusercontent.com/win30221/claimcountry/09faebd059e8a183ea0ede3a57f874e2eeb481f707ce40a15fd2008dab0bf2cf/ClaimCountry.user.js) | 防守間隔可調、面板收合、待命恢復及最近 50 筆防守紀錄 |
| [v1.9](https://raw.githubusercontent.com/win30221/claimcountry/f2cd35a8c515482cdf5276b8699d29bacf169746cd1e58b07e5ec4182116060d/ClaimCountry.user.js) | 背景防守、累計自動送出與確認扣點次數 |
| [v1.10](https://raw.githubusercontent.com/win30221/claimcountry/01f52e8aea81c317a730a3a8d7655ca74a90a803bc26c84d1fe059e1310c9cd5/ClaimCountry.user.js) | 各國累計次數與 100–500 毫秒設定 |

## 驗證範圍

v1.0 點數已在遊戲中核對。v1.5 依 app-CZiVe9F7.js 的清單條件實作，已離線測試四欄更新、失守本土、30% 邊界、局部更新、快照與斷線。v1.6 以模擬介面測試選取、鎖定、切換目標、回補與停止條件。v1.7 使用模擬 WebSocket 測試操作確認、換目標、限制與停止條件，未在真實伺服器驗證自動操作。v1.8 以模擬連線測試間隔、收合、紀錄、待命及重連，尚未實機驗證。v1.9 模擬測試分頁切換、重複回覆和累計次數，未實測背景執行速度。詳見[封包筆記](docs/packets.md)。
