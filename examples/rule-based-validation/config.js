// =========================================
// 統一配置檔 - SMART Health IT 沙盒設定
// =========================================
// 使用說明：
// 1. 在 https://launch.smarthealthit.org 設定 App Launch URL 為：
//    http://localhost:5500/smart-launch.html
// 2. 設定 Redirect URI 為：
//    http://localhost:5500/callback.html
// 3. 如本地 port 不同，修改 FRONTEND_URL 即可

const CONFIG = {
  // SMART Health IT 沙盒 FHIR Server（會由 launch ISS 動態覆蓋）
  FHIR_BASE: "https://launch.smarthealthit.org/v/r4/fhir",

  // 本地前端（VS Code Live Server 預設 port）
  FRONTEND_URL: "http://localhost:5500",

  // OAuth Public Client（沙盒接受任意 client_id）
  CLIENT_ID: "mch-app",
};