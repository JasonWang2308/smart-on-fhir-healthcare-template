# SMART-on-FHIR Healthcare App Template

一個以 **FHIR R4 + SMART-on-FHIR + OAuth 2.0 + JWT** 為基礎的醫療應用模板。後端用 .NET（C#）做帳號 / JWT 簽發，外加一台 Node.js OAuth Server 模擬 EHR 授權流程。前端是一組可共用的 HTML（登入、授權回呼、SMART Launch、管理後台、忘記密碼），上面掛兩個範例功能模組。

A reference template for healthcare apps built on **FHIR R4 + SMART-on-FHIR + OAuth 2.0 + JWT**. The backend uses .NET (C#) for account / JWT issuance, plus a small Node.js OAuth server that simulates an EHR authorization flow. The frontend is a shared set of HTML pages (login, callback, SMART launch, admin, forgot-password) with two example feature modules wired on top.

> ⚠️ 範例模組中的臨床內容（評估指標說明、Protocol 訓練建議、規則表）已替換為 placeholder。本 repo 展示**架構與授權流程**，不是可直接臨床使用的系統。
> The clinical content in the example modules (protocol descriptions, validation rules) is placeholder. This repo demonstrates **architecture and auth flow**, not a clinically usable system.

---

## 它在做什麼 / What it does

兩個範例模組共用同一套登入、授權與 SMART Launch 流程：

Two example modules share the same login, authorization and SMART Launch flow:

1. **`examples/therapy-recommendation/`** — 評估病人九項指標（MMSE、MAS、MI-UL、TCT、Reach、HandToMouth、Pinch、NineHole、BoxBlock），用門檻判斷推薦 Protocol A–F，把歷史紀錄畫成雷達圖。
2. **`examples/rule-based-validation/`** — 從 FHIR Server 拉病人歷次 Procedure，依規則表（年齡 / 性別 / 頻率上限）找出**疑似重複的紀錄**，類似 CDS（臨床決策支援）的查核工具。

Both consume FHIR Patient / Procedure resources via the same auth layer.

---

## 技術棧 / Tech stack

| Layer | Tech |
|---|---|
| Backend Auth | ASP.NET Core (.NET 8), JWT, BCrypt, EF Core + SQLite, EmailService (SMTP) |
| OAuth Server | Node.js (Express), simulates SMART-on-FHIR authorization endpoint |
| Frontend | Plain HTML/CSS/JS + Tailwind via CDN, Chart.js for radar plots |
| Data | Public SMART sandbox `https://launch.smarthealthit.org/v/r4/fhir` + 4 local FHIR Bundle samples |
| Infra (used during dev) | Docker, GCP Compute Engine, static IP |

---

## 倉庫結構 / Repo layout

```
.
├── backend/
│   ├── AuthApi/                 # .NET 8 Web API — JWT login, register, password reset
│   │   ├── Controllers/AuthController.cs
│   │   ├── Data/AppDb.cs        # EF Core context + admin seeding
│   │   ├── Services/EmailService.cs
│   │   └── Migrations/
│   └── oauth-server/            # Node.js — /oauth/authorize, /oauth/token (SMART launch)
│       ├── server.js
│       └── Dockerfile
├── frontend/
│   └── common/                  # Pages shared by both example modules
│       ├── login.html
│       ├── callback.html        # OAuth code → token exchange + PKCE
│       ├── smart-launch.html    # SMART iss/launch parameter handling
│       ├── admin.html
│       ├── forgot-password.html
│       └── patient-register.html
├── examples/
│   ├── therapy-recommendation/  # Module 1: indicator-driven protocol selector
│   │   ├── index.html
│   │   ├── recommendation.js
│   │   └── config.example.js
│   └── rule-based-validation/   # Module 2: rule-engine over patient procedures
│       ├── index.html
│       ├── validation-logic.js
│       ├── validation-rules.js
│       ├── rules.json
│       └── config.example.js
├── sample-data/                 # 4 FHIR R4 transaction Bundles (PUT-style)
│   ├── patient-001.json
│   ├── patient-002.json
│   ├── patient-003.json
│   └── patient-004.json
└── README.md
```

---

## 我怎麼做出這個 / How I built it

### 起點 / Starting point

我有兩個比賽要交的 SMART-on-FHIR 應用，**功能不一樣，但都需要登入、SMART Launch、抓病人資料**。第一個我做出來時是把每個檔案揉成一坨；做到第二個我才意識到——這兩支幾乎可以共用一套 auth + 前端框架。

I had to ship two SMART-on-FHIR apps for a competition — different features, but both needed the same login, SMART Launch, and patient-fetching flow. After hacking the first one as a monolith, I realized while building the second: **these can share an auth + frontend layer**.

### 1. 研究階段 / Research

- 讀完 [SMART-on-FHIR](https://docs.smarthealthit.org/) 的 launch sequence、PKCE 流程、scopes 規範
- 翻了一下 [HL7 FHIR R4](https://hl7.org/fhir/R4/) 的 Patient / Procedure / Bundle 資源結構
- 比對 JWT 與 OAuth Token 在兩種登入路徑下要怎麼共存（我這個版本是 `localStorage` 二選一）
- GCP Compute Engine、Docker、Nginx 反向代理也是這段時間補的

### 2. 框架階段 / Scaffolding

第二個 app 寫到一半我就停下來，把這幾件事抽出來：

When the second app got messy, I stopped and extracted:

- **AuthApi (C#)**：純粹的帳號 + JWT 簽發 + 忘記密碼（驗證碼 → 重設 token）。和業務邏輯解耦
- **oauth-server (Node)**：獨立的 SMART launch endpoint，原本兩支都自己刻一份，現在共用一台
- **frontend/common/**：登入、callback、admin 這幾頁兩個模組長得幾乎一樣，抽成共用
- **examples/**：每個比賽作品變成一個資料夾，只放它特有的 `index.html` + 業務邏輯 JS

這個重構讓第一個比賽作品改起來簡單很多——只要改 `examples/rule-based-validation/`，auth 那邊不用碰。

### 3. AI 迭代階段 / AI-assisted iteration

- 大部分 C# / Node 程式碼是和 AI 對話迭代出來的，我負責定義介面與資料流，AI 寫實作
- 卡最久的點是 SMART launch 的 `iss` 參數和 token endpoint 的串接，文件分散在 SMART-on-FHIR 和 OAuth RFC 兩邊。AI 幫我整理出最小 working sample，我再對照 HL7 文件確認沒漏東西
- Docker 化、部到 GCP、申請靜態 IP、設 CORS 這些 ops 工作也是用 AI 加速完成（沒寫過 Docker 之前），但每個指令我都會先理解再貼

學到的事：**先把架構切出來，AI 才知道怎麼幫你寫**。先有 `AuthApi / oauth-server / examples` 這個拆法，AI 才不會把 OAuth 邏輯塞進業務 controller 裡。

I learned: AI does its best work when the architecture is already decided. Once I had the `AuthApi / oauth-server / examples` split, AI stopped trying to stuff OAuth logic into business controllers.

---

## 跑起來 / How to run

### Backend AuthApi (.NET 8)

```bash
cd backend/AuthApi
# Copy & edit config — set a real Jwt:Key and SMTP creds.
cp appsettings.example.json appsettings.Development.json
dotnet ef database update      # creates app.db
dotnet run                     # http://localhost:5287
```

Default seeded admin: `admin` / `__CHANGE_ME_ON_FIRST_RUN__` — **change immediately**.

### OAuth server (Node)

```bash
cd backend/oauth-server
cp .env.example .env
npm install
node server.js                 # http://localhost:8080
```

### Frontend

Any static server works:

```bash
cd frontend
python3 -m http.server 5501
# Open http://localhost:5501/common/login.html
```

Each example has its own `config.js` (copy from `config.example.js`) pointing at the three backends above.

---

## Sample data

The four files under `sample-data/` are valid FHIR R4 transaction Bundles using **publicly available SNOMED-CT codes**. You can POST them to any FHIR server (e.g. the public SMART sandbox):

```bash
curl -X POST -H "Content-Type: application/fhir+json" \
  --data-binary @sample-data/patient-001.json \
  https://launch.smarthealthit.org/v/r4/fhir
```

---

## 後續可以做的事 / Next steps

- 拿掉 `localStorage` 存 token，改 httpOnly cookie
- 加 OpenAPI / Swagger（C# 端其實已內建）
- 把 `examples/` 改成插件式，動態註冊到 admin 後台
- 補單元測試（目前完全靠手動測試）

---

## License

MIT — see [LICENSE](LICENSE).
