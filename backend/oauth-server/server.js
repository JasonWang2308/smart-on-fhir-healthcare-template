const express = require("express");
const bodyParser = require("body-parser");
const crypto = require("crypto");
const cors = require("cors");

const app = express();

// =========================================
// 環境變數配置
// =========================================
const HOST = process.env.HOST || "<YOUR_HOST>";
const PORT = process.env.PORT || 9001;
const PROTOCOL = process.env.PROTOCOL || "http";
const BASE_URL = `${PROTOCOL}://${HOST}:${PORT}`;

console.log("=========================================");
console.log("OAuth Server Configuration:");
console.log(`  BASE_URL: ${BASE_URL}`);
console.log(`  HOST: ${HOST}`);
console.log(`  PORT: ${PORT}`);
console.log("=========================================");

// CORS 配置 - 完整設定以支援 OPTIONS Preflight
app.use(cors({
  origin: '*',  // 允許所有來源，生產環境建議限制
  credentials: true,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Accept', 'Authorization'],
  exposedHeaders: ['Content-Type'],
  maxAge: 86400  // 24 小時，減少 preflight 請求頻率
}));

// 請求日誌 middleware (用於調試 CORS)
app.use((req, res, next) => {
  console.log(`${req.method} ${req.path}`);
  if (req.method === 'OPTIONS') {
    console.log('  ⚠ Preflight Request');
  }
  next();
});

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

// In-memory auth codes
const authCodes = new Map();

// -----------------------------
// SMART .well-known configuration
// -----------------------------
app.get("/.well-known/smart-configuration", (req, res) => {
  res.json({
    authorization_endpoint: `${BASE_URL}/oauth/authorize`,
    token_endpoint: `${BASE_URL}/oauth/token`,
    grant_types_supported: ["authorization_code"],
    response_types_supported: ["code"],
    code_challenge_methods_supported: ["S256"],  // 支援 PKCE
    scopes_supported: [
      "openid",
      "profile",
      "launch",
      "launch/patient",
      "patient/Patient.read",
      "patient/Observation.read"
    ]
  });
});

// -----------------------------
// /oauth/authorize
// -----------------------------
app.get("/oauth/authorize", (req, res) => {
  const {
    response_type,
    client_id,
    redirect_uri,
    scope,
    state,
    code_challenge,
    code_challenge_method
  } = req.query;

  if (response_type !== "code") {
    return res.status(400).send("unsupported response_type");
  }

  // Generate authorization code
  const code = crypto.randomBytes(32).toString("hex");

  // Store for exchange
  authCodes.set(code, {
    client_id,
    redirect_uri,
    scope,
    state,
    code_challenge,
    code_challenge_method,
    patient: "IDDEMO0001",
    encounter: "E000000001"
  });

  console.log("✔ AUTH CODE ISSUED:", code);

  // Redirect back to callback
  const url = new URL(redirect_uri);
  url.searchParams.set("code", code);
  url.searchParams.set("state", state);

  return res.redirect(url.toString());
});

// -----------------------------
// /oauth/token
// -----------------------------
// 顯式處理 OPTIONS preflight request
app.options("/oauth/token", (req, res) => {
  res.status(200).end();
});

app.post("/oauth/token", async (req, res) => {
  const {
    grant_type,
    code,
    redirect_uri,
    client_id,
    code_verifier
  } = req.body;

  if (grant_type !== "authorization_code") {
    return res.status(400).json({ error: "unsupported_grant_type" });
  }

  if (!authCodes.has(code)) {
    return res.status(400).json({ error: "invalid_code" });
  }

  const saved = authCodes.get(code);

  // PKCE validation
  if (saved.code_challenge) {
    const hash = crypto
      .createHash("sha256")
      .update(code_verifier)
      .digest("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=/g, "");

    if (saved.code_challenge !== hash) {
      return res.status(400).json({ error: "invalid_code_verifier" });
    }
  }

  // Generate access token
  const accessToken = crypto.randomBytes(32).toString("hex");

  const response = {
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: 3600,
    patient: saved.patient,
    encounter: saved.encounter,
    scope: saved.scope
  };

  console.log("✔ TOKEN ISSUED:", response);

  return res.json(response);
});

// -----------------------------
app.get("/", (req, res) => {
  res.send("OAuth Server running!");
});

// -----------------------------
// 監聽所有網路介面（允許外部連線）
// -----------------------------
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ OAuth server running on ${BASE_URL}`);
  console.log(`✅ Listening on all interfaces (0.0.0.0:${PORT})`);
});
