// =========================================
// 統一配置檔 - 所有服務端點設定
// =========================================
// 使用說明：
// 1. 本地開發：保持預設值即可
// 2. 部署到 GCP VM：修改 HOST 為 VM 的外部 IP 或域名
// 3. 例如：const HOST = "http://35.123.456.789" 或 "http://your-domain.com"

const HOST = "<YOUR_HOST>";  // 修改這裡！部署時改成 VM IP 或域名，例如 "35.123.456.789" 或 "your-domain.com"
const PROTOCOL = "http";   // 如果使用 HTTPS，改成 "https"

const CONFIG = {
  // FHIR Server (Port 8080)
  FHIR_BASE: `${PROTOCOL}://${HOST}:8080/fhir`,

  // .NET API Server (Port 5287)
  apiBase: `${PROTOCOL}://${HOST}:5287/api`,

  // OAuth Server (Port 9001)
  OAUTH_SERVER: `${PROTOCOL}://${HOST}:9001`,

  // 前端 Server (Port 5501)
  FRONTEND_URL: `${PROTOCOL}://${HOST}:5501`,

  // OAuth Client 設定
  CLIENT_ID: "gloreha-app",
  CLIENT_SECRET: "your-app-secret-key-here",

  // CORS 設定 (供後端參考)
  ALLOWED_ORIGINS: [
    `${PROTOCOL}://${HOST}:5501`,
    `${PROTOCOL}://127.0.0.1:5501`,
    `${PROTOCOL}://localhost:5501`
  ]
};