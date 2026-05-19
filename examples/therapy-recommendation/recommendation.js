// =============================
// ✅ FHIR Server 設定
// =============================
const BASE_URL = CONFIG.FHIR_BASE;

// =============================
// ✅ 量表定義
// =============================
const INDICATORS = [
  { key: "MMSE", labels: ["MMSE", "Mini-Mental", "MSE"] },
  { key: "MAS", labels: ["MAS", "Muscle Tone", "Modified Ashworth"] },
  { key: "MI_UL", labels: ["Motricity Index – UL", "Motricity Index-UL", "MI-UL", "MI_UL"] },
  { key: "TCT", labels: ["TCT", "Trunk Control Test"] },
  { key: "Reach", labels: ["Reach"] },
  { key: "HandToMouth", labels: ["Hand-to-Mouth", "Hand to Mouth", "HandToMouth"] },
  { key: "Pinch", labels: ["Pinch"] },
  { key: "NineHole", labels: ["Nine Hole Peg Test", "Nine-hole", "9-hole", "NineHole"] },
  { key: "BoxBlock", labels: ["Box & Block", "Box and Block", "BoxBlock"] }
];

let currentValues = {};
let currentProtocols = [];
let selectedProtocol = null;

// =============================
// ✅ Protocol 訓練方案資料（供歷史紀錄使用）
// =============================
// NOTE: Protocol descriptions and content are placeholder text.
// Replace each entry with your own clinical content for production use.
window.protocolsData = {
  "A": {
    description: "Protocol A — placeholder description for the lowest-function tier",
    content: [
      "Example exercise A1 — replace with your own content",
      "Example exercise A2 — replace with your own content",
      "Example exercise A3 — replace with your own content"
    ]
  },
  "B": {
    description: "Protocol B — placeholder description",
    content: [
      "Example exercise B1 — replace with your own content",
      "Example exercise B2 — replace with your own content",
      "Example exercise B3 — replace with your own content"
    ]
  },
  "C": {
    description: "Protocol C — placeholder description",
    content: [
      "Example exercise C1 — replace with your own content",
      "Example exercise C2 — replace with your own content",
      "Example exercise C3 — replace with your own content"
    ]
  },
  "D": {
    description: "Protocol D — placeholder description",
    content: [
      "Example exercise D1 — replace with your own content",
      "Example exercise D2 — replace with your own content",
      "Example exercise D3 — replace with your own content"
    ]
  },
  "E": {
    description: "Protocol E — placeholder description",
    content: [
      "Example exercise E1 — replace with your own content",
      "Example exercise E2 — replace with your own content",
      "Example exercise E3 — replace with your own content"
    ]
  },
  "F": {
    description: "Protocol F — placeholder description for the highest-function tier",
    content: [
      "Example exercise F1 — replace with your own content",
      "Example exercise F2 — replace with your own content",
      "Example exercise F3 — replace with your own content"
    ]
  }
};

// =============================
// ✅ 獲取 Authorization Header
// =============================
function getAuthHeader() {
  const headers = {
    "Accept": "application/fhir+json"
  };
  
  // 優先使用 OAuth Token，次選 JWT
  const oauthToken = localStorage.getItem("access_token");
  const jwtToken = localStorage.getItem("jwt");
  
  if (oauthToken) {
    headers["Authorization"] = `Bearer ${oauthToken}`;
    console.log("📦 使用 OAuth Token");
  } else if (jwtToken) {
    headers["Authorization"] = `Bearer ${jwtToken}`;
    console.log("📦 使用 JWT Token");
  } else {
    console.warn("⚠️ 未找到認證令牌");
  }
  
  return headers;
}

// =============================
// ✅ 新增：數值顏色分類
// =============================
function getValueClass(indicator, value) {
  if (value === null || value === undefined) return "";
  
  const thresholds = {
    "MMSE": { low: 23, high: 27 },
    "MI_UL": { low: 18, high: 50 },
    "TCT": { low: 25, high: 75 },
    "MAS": { low: 1, high: 2 },
    "Reach": { low: 2, high: 4 },
    "HandToMouth": { low: 2, high: 3 },
    "Pinch": { low: 19, high: 22 },
    "NineHole": { low: 30, high: 20 }, // 越低越好（秒數）
    "BoxBlock": { low: 30, high: 50 } // 越高越好（個數/分）
  };
  
  if (!thresholds[indicator]) return "";
  
  if (indicator === "MAS" || indicator === "NineHole") {
    // MAS 和 NineHole 越低越好
    return value <= thresholds[indicator].low ? "good" : 
           value <= thresholds[indicator].high ? "fair" : "poor";
  } else {
    // 其他指標越高越好
    return value >= thresholds[indicator].high ? "good" : 
           value >= thresholds[indicator].low ? "fair" : "poor";
  }
}

// =============================
// ✅ 新增：載入狀態管理
// =============================
function showLoadingState(show) {
  let loadingEl = document.getElementById("loadingIndicator");
  
  if (!loadingEl && show) {
    // 動態創建載入指示器
    loadingEl = document.createElement("div");
    loadingEl.id = "loadingIndicator";
    loadingEl.className = "loading-indicator";
    loadingEl.innerHTML = `
      <div class="spinner"></div>
      <p>正在載入評估資料...</p>
    `;
    
    // 插入到查詢卡後面
    const container = document.querySelector(".container");
    const firstCard = document.querySelector(".card");
    if (container && firstCard) {
      container.insertBefore(loadingEl, firstCard.nextSibling);
    }
  }
  
  if (loadingEl) {
    loadingEl.style.display = show ? "block" : "none";
  }
}

// =============================
// ✅ 新增：通知系統
// =============================
function showNotification(message, type = "info") {
  // 移除現有通知
  const existing = document.querySelector(".notification");
  if (existing) existing.remove();
  
  const notification = document.createElement("div");
  notification.className = `notification ${type}`;
  notification.innerHTML = `
    <span>${message}</span>
    <button onclick="this.parentElement.remove()" style="
      background: none;
      border: none;
      font-size: 18px;
      cursor: pointer;
      color: #666;
      margin-left: 10px;
    ">×</button>
  `;
  
  // 動態樣式
  const bgColor = type === "error" ? "#fee" : type === "success" ? "#efe" : "#eef";
  const borderColor = type === "error" ? "#f99" : type === "success" ? "#9f9" : "#99f";
  
  notification.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    padding: 12px 20px;
    background: ${bgColor};
    border: 1px solid ${borderColor};
    border-radius: 8px;
    z-index: 9999;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 14px;
    min-width: 300px;
    max-width: 500px;
  `;
  
  document.body.appendChild(notification);
  
  // 自動消失（錯誤通知停留較久）
  const duration = type === "error" ? 8000 : 5000;
  setTimeout(() => {
    if (notification.parentElement) {
      notification.remove();
    }
  }, duration);
}

// =============================
// ✅ 畫空表格
// =============================
function renderEmptyTable() {
  const tbody = document.getElementById("indicatorTable");
  tbody.innerHTML = "";
  INDICATORS.forEach(ind => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${ind.key}</td>
      <td id="val_${ind.key}">未填</td>
    `;
    tbody.appendChild(tr);
  });
}

// =============================
// ✅ 查病人（符合 TW Core 規範）
// =============================
async function searchPatient(idn) {
  if (!idn) {
    showNotification("請輸入National ID或Insurance Card No.", "error");
    return null;
  }

  // 判斷是National ID還是Insurance Card No.，並使用 TW Core 規範的 system URL
  let identifierSystem;
  const trimmedIdn = idn.trim().toUpperCase();

  // 台灣National ID格式：1個英文字母 + 9個數字
  const idCardPattern = /^[A-Z][0-9]{9}$/;
  // Insurance Card No.格式：10位數字
  const nhiCardPattern = /^[0-9]{10}$/;

  if (idCardPattern.test(trimmedIdn)) {
    // National ID號 - 使用內政部 system
    identifierSystem = "http://www.example-civil-registry.org/";
  } else if (nhiCardPattern.test(trimmedIdn)) {
    // Insurance Card No. - 使用health-authority system
    identifierSystem = "http://www.example-health-agency.org/";
  } else {
    showNotification("National ID格式應為1個英文字母+9個數字，Insurance Card No.應為10位數字", "error");
    return null;
  }

  // 使用 TW Core 規範的 identifier 查詢格式：system|value
  const identifierQuery = `${identifierSystem}|${trimmedIdn}`;
  const url = `${BASE_URL}/Patient?identifier=${encodeURIComponent(identifierQuery)}`;
  const headers = getAuthHeader();

  try {
    const res = await fetch(url, { headers });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }

    const data = await res.json();

    if (!data.entry || data.entry.length === 0) {
      showNotification("找不到這個 identifier 的病人", "error");
      document.getElementById("patientInfo").innerText = "找不到這個 identifier 的病人";
      return null;
    }

    const patient = data.entry[0].resource;
    const name = patient.name?.[0]?.text || patient.name?.[0]?.family || "(無名)";
    const gender = patient.gender || "未知";
    const birth = patient.birthDate ? `生日: ${patient.birthDate}` : "";

    // 提取National ID號和Insurance Card No.
    const nationalIdObj = patient.identifier?.find(id => id.system === 'http://www.example-civil-registry.org/');
    const healthCardIdObj = patient.identifier?.find(id => id.system === 'http://www.example-health-agency.org/');
    const nationalId = nationalIdObj?.value || '';
    const healthCardId = healthCardIdObj?.value || '';

    const idInfo = [];
    if (nationalId) idInfo.push(`National ID號: ${nationalId}`);
    if (healthCardId) idInfo.push(`Insurance Card No.: ${healthCardId}`);
    const idInfoText = idInfo.length > 0 ? ` | ${idInfo.join(' | ')}` : '';

    document.getElementById("patientInfo").innerText =
      `${name} (${gender}) ${birth}${idInfoText} — Patient/${patient.id}`;

    showNotification(`成功找到病人: ${name}`, "success");
    return patient;
  } catch (e) {
    console.error(e);
    showNotification("查詢病人失敗: " + e.message, "error");
    document.getElementById("patientInfo").innerText = "查詢失敗：" + e.message;
    return null;
  }
}

// =============================
// ✅ 抓 Observation（改進版）
// =============================
async function loadObservations(pid) {
  showLoadingState(true);
  renderEmptyTable();
  currentValues = {};

  const url = `${BASE_URL}/Observation?patient=${encodeURIComponent(pid)}&_count=100`;
  const headers = getAuthHeader();

  try {
    const res = await fetch(url, { headers });
    
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }
    
    const data = await res.json();
    const entries = data.entry || [];

    // 使用 Set 追踪已找到的唯一指標
    const foundIndicators = new Set();

    entries.forEach(e => {
      const obs = e.resource;
      const name = obs.code?.text || obs.code?.coding?.[0]?.display || "";
      const val = obs.valueQuantity?.value ?? obs.valueString ?? null;
      if (!name || val === null) return;

      INDICATORS.forEach(ind => {
        const hit = ind.labels.some(label =>
          name.toLowerCase().includes(label.toLowerCase())
        );
        if (hit) {
          currentValues[ind.key] = Number(val);
          const cell = document.getElementById(`val_${ind.key}`);
          if (cell) {
            cell.textContent = val;
            // 根據數值添加顏色標記
            cell.className = getValueClass(ind.key, val);
          }
          foundIndicators.add(ind.key); // 記錄唯一指標
        }
      });
    });

    const foundCount = foundIndicators.size; // 計算唯一指標數量
    console.log("✅ 評估資料載入完成，找到", foundCount, "個指標:", currentValues);

    if (foundCount === 0) {
      showNotification("未找到任何評估量表資料", "warning");
    } else {
      showNotification(`成功載入 ${foundCount} 個評估指標`, "success");
    }
    
    return currentValues;
    
  } catch (e) {
    console.error("❌ 載入評估資料失敗:", e);
    showNotification("載入評估資料時發生錯誤: " + e.message, "error");
    return null;
  } finally {
    showLoadingState(false);
  }
}

// =============================
// ✅ 檢查缺失量表
// =============================
function getMissingScales() {
  const missing = [];
  const required = ["MMSE", "MAS", "MI_UL", "TCT"];
  
  required.forEach(scale => {
    if (currentValues[scale] === undefined || currentValues[scale] === null) {
      missing.push(scale);
    }
  });
  
  return missing;
}

// =============================
// ✅ 更新評估摘要
// =============================
function updateAssessmentSummary() {
  const summaryDiv = document.getElementById("assessmentSummary");
  let html = "";
  
  INDICATORS.forEach(ind => {
    const value = currentValues[ind.key] ?? "未評估";
    html += `<div style="margin-bottom: 8px;"><strong>${ind.key}:</strong> ${value}</div>`;
  });
  
  summaryDiv.innerHTML = html;
}

// =============================
// ✅ 判斷 A~F（改進版）
// =============================
function makeRecommendation(returnOnly = false) {
  const text = returnOnly ? null : document.getElementById("recommendText");
  const why = returnOnly ? null : document.getElementById("recommendWhy");
  const protocolSelector = returnOnly ? null : document.getElementById("protocolSelector");

  const mmse  = currentValues["MMSE"] ?? null;
  const mas   = currentValues["MAS"] ?? null;
  const mi    = currentValues["MI_UL"] ?? null;
  const tct   = currentValues["TCT"] ?? null;
  const reach = currentValues["Reach"] ?? null;
  const hm    = currentValues["HandToMouth"] ?? null;
  const pinch = currentValues["Pinch"] ?? null;

  // 更新評估摘要（僅在非returnOnly模式）
  if (!returnOnly) {
    updateAssessmentSummary();
  }

  // ✅ 1. 先檢查基本必要資料
  const hasBasicData = (mmse !== null && mas !== null && mi !== null && tct !== null);
  if (!hasBasicData) {
    if (returnOnly) {
      return [{ protocol: "INSUFFICIENT_DATA", extra: {}, reason: "資料不足，無法進行臨床判斷" }];
    }
    showResult("INSUFFICIENT_DATA", text, why);
    showProtocolContent("INSUFFICIENT_DATA");
    return [];
  }

  // ✅ 收集所有符合的 protocol
  currentProtocols = [];

  // ✅ Protocol A
  if (
    mas >= 2 && mas <= 3 &&
    mmse <= 23 &&
    mi <= 18
  ) {
    const needsWheelchair = (tct <= 25);
    const noDAS = (reach === 0 && hm === 0);
    currentProtocols.push({ 
      protocol: "A", 
      extra: { needsWheelchair, noDAS },
      reason: "符合嚴重功能障礙條件"
    });
  }

  // ✅ Protocol B
  if (
    mas <= 2 &&
    mmse >= 23 &&
    mi >= 18 && mi <= 50 &&
    tct > 50
  ) {
    const useDAS = (reach === 1 && hm === 1);
    const hasNeglect = true;
    currentProtocols.push({ 
      protocol: "B", 
      extra: { useDAS, hasNeglect },
      reason: "符合輕度運動功能恢復條件"
    });
  }

  // ✅ Protocol C
  if (
    mas <= 1 &&
    mmse >= 23 &&
    mi >= 50 && mi <= 75 &&
    tct > 75 &&
    (reach === null || reach >= 2) &&
    (hm === null || hm >= 2)
  ) {
    const forNeglectRecovery = (mmse >= 24);
    const forThalamicHand = true;
    currentProtocols.push({ 
      protocol: "C", 
      extra: { forNeglectRecovery, forThalamicHand },
      reason: "符合中度運動功能恢復條件"
    });
  }

  // ✅ Protocol D
  if (
    mas <= 1 &&
    mmse >= 23 &&
    mi >= 50 && mi <= 75 &&
    pinch >= 19 && pinch <= 33 &&
    tct > 75 &&
    (reach === null || reach >= 2) &&
    (hm === null || hm >= 2)
  ) {
    const forThalamicHand = true;
    currentProtocols.push({ 
      protocol: "D", 
      extra: { forThalamicHand },
      reason: "符合中度運動功能恢復且捏力良好條件"
    });
  }

  // ✅ Protocol E
  if (
    mas <= 1 &&
    mmse >= 23 &&
    mi > 75 &&
    pinch > 22 &&
    tct === 100 &&
    (reach === null || reach >= 2) &&
    (hm === null || hm >= 2)
  ) {
    const forAtaxicHand = true;
    currentProtocols.push({ 
      protocol: "E", 
      extra: { forAtaxicHand },
      reason: "符合良好運動功能恢復條件"
    });
  }

  // ✅ Protocol F
  if (
    mas === 0 &&
    mmse >= 23 &&
    mi > 75 &&
    pinch > 22 &&
    tct === 100 &&
    (reach === null || reach >= 2) &&
    (hm === null || hm >= 2)
  ) {
    const forAtaxicHand = true;
    const advancedRehab = true;
    currentProtocols.push({ 
      protocol: "F", 
      extra: { forAtaxicHand, advancedRehab },
      reason: "符合優秀運動功能恢復條件"
    });
  }

  // ✅ 根據符合的 protocol 數量顯示結果
  if (returnOnly) {
    // 只返回結果，不顯示 UI
    if (currentProtocols.length === 0) {
      return [{ protocol: "NOT_ELIGIBLE", extra: {}, reason: "不需要使用上肢訓練評估系統" }];
    }
    return currentProtocols;
  }

  if (currentProtocols.length === 0) {
    showResult("NOT_ELIGIBLE", text, why);
    showProtocolContent("NOT_ELIGIBLE");
  } else if (currentProtocols.length === 1) {
    const { protocol, extra } = currentProtocols[0];
    selectedProtocol = protocol;
    showResult(protocol, text, why, extra);
    showProtocolContent(protocol, extra);
  } else {
    showMultipleProtocols(currentProtocols, text, why);
  }

  return currentProtocols;
}

// =============================
// ✅ 顯示多個符合的 protocol
// =============================
function showMultipleProtocols(protocols, text, why) {
  const protocolSelector = document.getElementById("protocolSelector");
  
  // 顯示選擇器
  protocolSelector.style.display = "flex";
  
  let protocolsHTML = protocols.map(p => 
    `<div class="protocol-option ${p.protocol === selectedProtocol ? 'active' : ''}" 
          data-protocol="${p.protocol}" 
          data-extra='${JSON.stringify(p.extra)}'>
      🎯 Protocol ${p.protocol}
    </div>`
  ).join('');

  protocolSelector.innerHTML = protocolsHTML;

  text.innerHTML = `<span class="ok">📋 找到 ${protocols.length} 個符合的訓練方案</span>`;
  why.innerHTML = `<strong>請選擇適合的訓練方案：</strong>`;

  // 添加點擊事件
  document.querySelectorAll('.protocol-option').forEach(option => {
    option.addEventListener('click', function() {
      const protocol = this.getAttribute('data-protocol');
      const extra = JSON.parse(this.getAttribute('data-extra'));
      
      selectedProtocol = protocol;
      
      // 更新選中狀態
      document.querySelectorAll('.protocol-option').forEach(opt => {
        opt.classList.remove('active');
      });
      this.classList.add('active');
      
      showResult(protocol, text, why, extra);
      showProtocolContent(protocol, extra);
    });
  });

  // 預設選擇第一個
  if (protocols.length > 0 && !selectedProtocol) {
    const firstOption = protocolSelector.querySelector('.protocol-option');
    if (firstOption) {
      firstOption.click();
    }
  }
}

// =============================
// ✅ 統一顯示建議
// =============================
function showResult(protocol, text, why, extra = {}) {
  const missingScales = getMissingScales();

  switch (protocol) {
    case "INSUFFICIENT_DATA":
      text.innerHTML = `<span class="warn">📋 資料不足，無法進行臨床判斷</span>`;
      why.innerHTML = `
        <strong>缺少必要評估量表：</strong><br>
        ${missingScales.length > 0 ? missingScales.join("、") : "基本認知與運動功能評估"}<br>
        <em>請點擊下方「新增檢查紀錄」按鈕以補充評估資料</em>
      `;
      break;

    case "NOT_ELIGIBLE":
      text.innerHTML = `<span class="warn">✅ 不需要使用 上肢訓練評估系統</span>`;
      why.innerText = "根據評估結果，患者目前不需要使用 上肢訓練評估系統系統。";
      break;

    default:
      text.innerHTML = `<span class="ok">🎯 推薦：Protocol ${protocol}</span>`;
      let reason = "符合該分級之臨床條件";
      if (extra.useDAS) {
        reason += "（建議使用 DAS 動態手臂支持）";
      }
      if (extra.hasNeglect) {
        reason += "（適用忽略症恢復期）";
      }
      if (extra.forThalamicHand) {
        reason += "（適用丘腦手治療）";
      }
      if (extra.forAtaxicHand) {
        reason += "（適用失調手治療）";
      }
      why.innerText = reason;
  }
}

// =============================
// ✅ 顯示 Protocol 內容（完整版）
// =============================
function showProtocolContent(protocol, extra = {}) {
  const box = document.getElementById("protocolContent");
  
  let html = "";
  const mmse = currentValues["MMSE"] ?? "未評估";
  const mas = currentValues["MAS"] ?? "未評估";
  const mi = currentValues["MI_UL"] ?? "未評估";
  const tct = currentValues["TCT"] ?? "未評估";
  const reach = currentValues["Reach"] ?? "未評估";
  const hm = currentValues["HandToMouth"] ?? "未評估";
  const pinch = currentValues["Pinch"] ?? "未評估";
  const nineHole = currentValues["NineHole"] ?? "未評估";
  const boxBlock = currentValues["BoxBlock"] ?? "未評估";

  switch (protocol) {
    case "INSUFFICIENT_DATA":
      const missing = getMissingScales();
      html = `
        <h3>📋 需要補齊評估資料</h3>
        <div class="protocol-section">
          <h4>🔍 缺失的必要評估</h4>
          <div style="background: #fff3cd; padding: 12px; border-radius: 8px;">
            <ul>
              ${missing.map(scale => `<li><strong>${scale}</strong></li>`).join('')}
            </ul>
          </div>
        </div>
        
        <div class="protocol-section">
          <h4>💡 臨床建議</h4>
          <ul>
            <li>請先完成基本認知與運動功能評估</li>
            <li>建議評估順序：MMSE → MAS → MI-UL → TCT</li>
            <li>完成評估後重新進行分析</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>📊 各量表臨床意義</h4>
          <ul>
            <li><strong>MMSE</strong>：認知功能篩檢</li>
            <li><strong>MAS</strong>：肌肉張力評估</li>
            <li><strong>MI-UL</strong>：上肢運動功能</li>
            <li><strong>TCT</strong>：軀幹控制能力</li>
          </ul>
        </div>
      `;
      break;

    case "A":
      const needsWheelchair = (tct <= 25) ? "（需使用輪椅搭配姿勢支持）" : "";
      const noDAS = (reach === 0 && hm === 0) ? "（不建議使用DAS）" : "";
      
      html = `
        <h3>Protocol A - 基礎被動訓練</h3>
        
        <div class="special-case">
          <strong>特殊配置：</strong> ${needsWheelchair} ${noDAS}
        </div>
        
        <div class="protocol-section">
          <h4>👥 適用對象</h4>
          <ul>
            <li>認知功能受損（MMSE ≤ 23）</li>
            <li>完全無法自主活動</li>
            <li>上肢控制極差（MI-UL ≤ 18）</li>
            <li>中度至重度張力（MAS 2-3）</li>
            <li>也適用於臂神經叢損傷、周邊神經損傷、術後早期</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🛠️ 設備配置</h4>
          <ul>
            <li><strong>患側手：</strong>Gloreha Brace + Glove（搭配活動線）</li>
            <li>${noDAS ? '不使用DAS動態手臂支持' : '可考慮使用DAS動態手臂支持'}</li>
            ${needsWheelchair ? '<li><strong>姿勢支持：</strong>輪椅搭配姿勢支持系統</li>' : ''}
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🏃‍♂️ 訓練內容</h4>
          <ul>
            <li><strong>被動活動訓練：</strong>全範圍關節被動運動</li>
            <li><strong>密集活動與3D動畫：</strong>視聽效果強化神經可塑性</li>
            <li><strong>動作觀察療法：</strong>視頻預覽支持運動規劃</li>
            <li><strong>感覺辨識訓練：</strong>閉眼猜測移動手指</li>
            <li><strong>模仿訓練：</strong>用健側手模仿患側動作</li>
            <li><strong>視覺探索：</strong>刺激患側視覺注意力</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🎯 訓練目標</h4>
          <ul>
            <li>增加被動關節活動度</li>
            <li>降低/預防張力過高</li>
            <li>減輕水腫和疼痛</li>
            <li>增加前臂血管脈動</li>
            <li>減輕沉重感和僵硬感</li>
            <li>刺激患側視覺和空間探索</li>
            <li>促進神經可塑性</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>📊 評估監測</h4>
          <ul>
            <li>每週評估關節活動度變化</li>
            <li>監測MAS分數變化</li>
            <li>評估疼痛程度（NRS）</li>
            <li>觀察水腫改善情況</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>⏱️ 訓練參數</h4>
          <ul>
            <li><strong>劑量：</strong> 25-40 分鐘/天</li>
            <li><strong>進階時機：</strong> 當MI-UL > 18 且 MMSE > 23 時可考慮Protocol B</li>
          </ul>
        </div>
      `;
      break;

    case "B":
      const useDAS = (reach === 1 && hm === 1) ? "（建議使用DAS）" : "";
      const hasNeglect = "（適用忽略症恢復期）";
      
      html = `
        <h3>Protocol B - 雙側鏡像訓練</h3>
        
        <div class="special-case">
          <strong>特殊配置：</strong> ${useDAS} ${hasNeglect}
        </div>
        
        <div class="protocol-section">
          <h4>👥 適用對象</h4>
          <ul>
            <li>合作患者（MMSE ≥ 23）</li>
            <li>輕度運動功能（MI-UL 18-50）</li>
            <li>上肢控制有限</li>
            <li>手口動作和伸展能力有限</li>
            <li>良好的軀幹控制（TCT > 50）</li>
            <li>忽略症恢復期患者</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🛠️ 設備配置</h4>
          <ul>
            <li><strong>患側手：</strong>Gloreha Brace + Glove（搭配活動線）</li>
            <li><strong>健側手：</strong>Gloreha Sensor Glove（無活動線）</li>
            ${useDAS ? '<li><strong>手臂支持：</strong>DAS 動態手臂支持系統</li>' : ''}
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🏃‍♂️ 訓練內容</h4>
          <ul>
            <li><strong>被動活動訓練：</strong>維持關節活動度</li>
            <li><strong>動態鏡像療法：</strong>健側手主動運動，設備在患側複製</li>
            <li><strong>雙側同步訓練：</strong>觀看雙手3D動畫同步運動</li>
            <li><strong>主動輔助抓握：</strong>在設備輔助下進行功能性抓握</li>
            <li><strong>視覺探索訓練：</strong>針對忽略症的空間探索練習</li>
            <li><strong>功能性姿勢訓練：</strong>模擬日常功能性動作</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🎯 訓練目標</h4>
          <ul>
            <li>透過功能性姿勢訓練增強功能獨立性</li>
            <li>增加主動關節活動度</li>
            <li>減輕沉重感和僵硬感</li>
            <li>刺激視覺和空間探索（特別針對忽略症）</li>
            <li>增加握力和捏力</li>
            <li>增強單側和雙側協調性</li>
            <li>改善運動計畫能力</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>📊 進階評估</h4>
          <ul>
            <li>Reach Test: ${reach !== "未評估" ? reach + "/5" : "建議評估"}</li>
            <li>Hand-to-Mouth: ${hm !== "未評估" ? hm + "/3" : "建議評估"}</li>
            <li>Nine Hole Peg Test: ${nineHole !== "未評估" ? nineHole + "秒" : "建議評估"}</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>⏱️ 訓練參數</h4>
          <ul>
            <li><strong>劑量：</strong> 25-40 分鐘/天</li>
            <li><strong>進階時機：</strong> 當MI-UL > 50 且 TCT > 75 時可考慮Protocol C</li>
          </ul>
        </div>
      `;
      break;

    case "C":
      html = `
        <h3>Protocol C - 功能性抓握訓練</h3>
        
        <div class="special-case">
          <strong>適用特殊情況：</strong>
          <ul>
            <li>高級忽略症恢復期</li>
            <li>丘腦手（Thalamic Hand）</li>
            <li>臂神經叢損傷／周邊神經損傷</li>
            <li>骨折後／肌腱切開術後早期</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>👥 適用對象</h4>
          <ul>
            <li>合作患者（MMSE ≥ 23）</li>
            <li>部分運動功能恢復（MI-UL 50-75）</li>
            <li>上肢、手口動作和伸展能力恢復</li>
            <li>良好的軀幹控制（TCT > 75）</li>
            <li>輕度張力（MAS ≤ 1）</li>
            <li>Reach ≥ 2, Hand-to-Mouth ≥ 2</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🛠️ 設備配置</h4>
          <ul>
            <li><strong>患側手：</strong>Gloreha Brace + Glove（搭配活動線）</li>
            <li><strong>健側手：</strong>Gloreha Sensor Glove（無活動線）</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🏃‍♂️ 訓練內容</h4>
          <ul>
            <li><strong>被動活動訓練：</strong>維持基礎關節活動度</li>
            <li><strong>抓取和握持練習：</strong>患者主動完成設備啟動的捏和握動作</li>
            <li><strong>真實物體互動：</strong>與實際物體進行功能性互動</li>
            <li><strong>動態鏡像療法 + 雙側抓握：</strong>健側手主動運動，設備在患側複製</li>
            <li><strong>物件操作任務：</strong>抓取、移動和釋放物體</li>
            <li><strong>雙側協調訓練：</strong>在整體運動任務中增強協調性</li>
            <li><strong>感覺整合訓練：</strong>結合觸覺、視覺反饋</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🎯 訓練目標</h4>
          <ul>
            <li>引入功能性練習</li>
            <li>增加主動關節活動度</li>
            <li>減輕沉重感和僵硬感</li>
            <li>改善視覺和空間探索</li>
            <li>增加握力和捏力</li>
            <li>增強單側和雙側協調性（包括整體運動任務）</li>
            <li>刺激感覺恢復</li>
            <li>改善運動控制精度</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>📊 進階評估建議</h4>
          <ul>
            <li>Nine Hole Peg Test: ${nineHole !== "未評估" ? nineHole + "秒" : "建議評估"}</li>
            <li>Box & Block Test: ${boxBlock !== "未評估" ? boxBlock + "個/分" : "建議評估"}</li>
            <li>Pinch Grip: ${pinch !== "未評估" ? pinch + "/33" : "建議評估"}</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>⏱️ 訓練參數</h4>
          <ul>
            <li><strong>劑量：</strong> 25-40 分鐘/天</li>
            <li><strong>進階時機：</strong> 當Pinch ≥ 19 且 MI-UL ≤ 75 時可考慮Protocol D</li>
          </ul>
        </div>
      `;
      break;

    case "D":
      html = `
        <h3>Protocol D - 主動輔助訓練</h3>
        
        <div class="special-case">
          <strong>適用特殊情況：</strong>
          <ul>
            <li>丘腦手（Thalamic Hand）治療</li>
            <li>臂神經叢損傷／周邊神經損傷</li>
            <li>骨折後／肌腱切開術後早期</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>👥 適用對象</h4>
          <ul>
            <li>合作患者（MMSE ≥ 23）</li>
            <li>運動功能顯著恢復（MI-UL 50-75）</li>
            <li>捏力恢復良好（Pinch Grasp 19-33）</li>
            <li>上肢、手口動作和伸展能力良好</li>
            <li>軀幹控制非常好（TCT > 75）</li>
            <li>輕度張力（MAS ≤ 1）</li>
            <li>Reach ≥ 2, Hand-to-Mouth ≥ 2</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🛠️ 設備配置</h4>
          <ul>
            <li><strong>患側手：</strong>Gloreha Sensor Glove（搭配活動線）</li>
            <li><strong>健側手：</strong>Gloreha Sensor Glove（無活動線）</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🏃‍♂️ 訓練內容</h4>
          <ul>
            <li><strong>雙側療法：</strong>動態鏡像療法 + 雙側抓握/伸展和減重</li>
            <li><strong>主動輔助活動：</strong>設備僅在必要時幫助患者進行手指屈伸</li>
            <li><strong>引導式主動輔助活動：</strong>漸進減少設備輔助程度</li>
            <li><strong>功能性任務：</strong>與真實物體互動（抓取/伸展和減重）</li>
            <li><strong>重量支撐訓練：</strong>在不同重量負荷下進行抓握</li>
            <li><strong>精細捏力訓練：</strong>針對19-33捏力範圍的強化</li>
            <li><strong>姿勢控制整合：</strong>結合軀幹穩定的上肢訓練</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🎯 訓練目標</h4>
          <ul>
            <li>透過功能性姿勢訓練改善功能獨立性</li>
            <li>增加主動關節活動度</li>
            <li>減輕沉重感和僵硬感</li>
            <li>改善視覺和空間探索</li>
            <li>增加握力和捏力</li>
            <li>增強單側和雙側協調性</li>
            <li>改善運動控制品質</li>
            <li>提升功能性任務表現</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>📊 功能評估</h4>
          <ul>
            <li>Pinch Grip Test: ${pinch !== "未評估" ? pinch + "/33" : "建議評估"}</li>
            <li>Box & Block Test: ${boxBlock !== "未評估" ? boxBlock + "個/分" : "建議評估"}</li>
            <li>Nine Hole Peg Test: ${nineHole !== "未評估" ? nineHole + "秒" : "建議評估"}</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>⏱️ 訓練參數</h4>
          <ul>
            <li><strong>劑量：</strong> 25-40 分鐘/天</li>
            <li><strong>進階時機：</strong> 當MI-UL > 75 且 Pinch > 22 且 TCT = 100 時可考慮Protocol E</li>
          </ul>
        </div>
      `;
      break;

    case "E":
      html = `
        <h3>Protocol E - 互動遊戲訓練</h3>
        
        <div class="special-case">
          <strong>適用特殊情況：</strong>
          <ul>
            <li>失調手治療（丘腦和小腦性）</li>
            <li>臂神經叢損傷中期復健</li>
            <li>周邊神經損傷中期復健</li>
            <li>骨折後／肌腱切開術後中期</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>👥 適用對象</h4>
          <ul>
            <li>合作患者（MMSE ≥ 23）</li>
            <li>運動功能顯著恢復（MI-UL > 75）</li>
            <li>捏力良好（Pinch Grasp > 22）</li>
            <li>上肢、手口動作和伸展能力良好</li>
            <li>完整的軀幹控制（TCT = 100）</li>
            <li>輕度張力（MAS ≤ 1）</li>
            <li>Reach ≥ 2, Hand-to-Mouth ≥ 2</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🛠️ 設備配置</h4>
          <ul>
            <li><strong>患側手：</strong>Gloreha Sensor Glove（搭配活動線）</li>
            <li><strong>主動輔助訓練：</strong>使用活動線進行必要輔助</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🏃‍♂️ 訓練內容</h4>
          <ul>
            <li><strong>主動輔助活動：</strong>設備增強獨立的手指屈伸</li>
            <li><strong>主動輔助功能性任務：</strong>鼓勵抓取和釋放真實物體</li>
            <li><strong>互動遊戲：</strong>使用感應手套進行遊戲式訓練</li>
            <li><strong>無運動支持的互動遊戲：</strong>在遊戲中執行和控制手指屈伸</li>
            <li><strong>伸展和減重訓練：</strong>功能性伸展結合重量管理</li>
            <li><strong>精細操作訓練：</strong>小物件操作和精細捏力</li>
            <li><strong>協調性遊戲：</strong>節奏性和時序性任務</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🎯 訓練目標</h4>
          <ul>
            <li>改善功能獨立性</li>
            <li>增加主動關節活動度</li>
            <li>減輕沉重感和僵硬感</li>
            <li>改善視覺和空間探索</li>
            <li>增加握力和捏力</li>
            <li>改善協調性</li>
            <li>提升運動計畫和執行能力</li>
            <li>增強運動學習和適應能力</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>📊 高階評估</h4>
          <ul>
            <li>Nine Hole Peg Test: ${nineHole !== "未評估" ? nineHole + "秒" : "建議評估"}</li>
            <li>Box & Block Test: ${boxBlock !== "未評估" ? boxBlock + "個/分" : "建議評估"}</li>
            <li>精細協調性：可考慮評估手部協調的細微指標</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>⏱️ 訓練參數</h4>
          <ul>
            <li><strong>劑量：</strong> 25-40 分鐘/天</li>
            <li><strong>進階時機：</strong> 當MAS = 0 時可考慮Protocol F</li>
          </ul>
        </div>
      `;
      break;

    case "F":
      html = `
        <h3>Protocol F - 精細功能訓練</h3>
        
        <div class="special-case">
          <strong>適用特殊情況：</strong>
          <ul>
            <li>失調手治療（丘腦和小腦性）</li>
            <li>臂神經叢損傷高級復健</li>
            <li>周邊神經損傷高級復健</li>
            <li>骨折後／肌腱切開術後晚期</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>👥 適用對象</h4>
          <ul>
            <li>合作患者（MMSE ≥ 23）</li>
            <li>運動功能恢復良好（MI-UL > 75）</li>
            <li>捏力優秀（Pinch Grasp > 22）</li>
            <li>上肢、手口動作和伸展能力良好</li>
            <li>完整的軀幹控制（TCT = 100）</li>
            <li>無張力（MAS = 0）</li>
            <li>Reach ≥ 2, Hand-to-Mouth ≥ 2</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🛠️ 設備配置</h4>
          <ul>
            <li><strong>患側手：</strong>Gloreha Sensor Glove（無活動線）</li>
            <li><strong>完全主動訓練：</strong>無運動支持的主動訓練</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🏃‍♂️ 訓練內容</h4>
          <ul>
            <li><strong>互動遊戲：</strong>使用感應手套進行遊戲式訓練</li>
            <li><strong>無運動支持的互動遊戲：</strong>在遊戲中完全主動控制手指屈伸</li>
            <li><strong>完全主動訓練：</strong>無設備輔助的主動運動</li>
            <li><strong>精細動作訓練：</strong>遠端精細運動協調</li>
            <li><strong>反應和節奏訓練：</strong>提升運動控制品質</li>
            <li><strong>複雜任務訓練：</strong>多步驟、多關節協調任務</li>
            <li><strong>功能性模擬：</strong>模擬日常生活複雜活動</li>
            <li><strong>認知-運動整合：</strong>結合注意力、執行功能的運動任務</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🎯 訓練目標</h4>
          <ul>
            <li>增強主動關節活動度的本體感覺控制</li>
            <li>改善遠端精細運動協調</li>
            <li>刺激與功能性姿勢相關的注意力、執行功能和規劃功能</li>
            <li>提升運動反應速度和準確性</li>
            <li>改善日常生活中的精細動作表現</li>
            <li>增強運動耐力和持久力</li>
            <li>提升複雜環境下的運動適應能力</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>📊 最終評估</h4>
          <ul>
            <li>Nine Hole Peg Test: ${nineHole !== "未評估" ? nineHole + "秒" : "建議評估"}</li>
            <li>Box & Block Test: ${boxBlock !== "未評估" ? boxBlock + "個/分" : "建議評估"}</li>
            <li>Motor Assessment Scale: 建議評估進階手部活動</li>
            <li>功能性獨立測量（FIM）：考慮全面功能評估</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>⏱️ 訓練參數</h4>
          <ul>
            <li><strong>劑量：</strong> 25-40 分鐘/天</li>
            <li><strong>畢業標準：</strong> 功能接近正常，可轉入社區復健或維持性訓練</li>
          </ul>
        </div>
      `;
      break;

    case "NOT_ELIGIBLE":
      html = `
        <h3>✅ 不需要使用 上肢訓練評估系統</h3>
        
        <div class="protocol-section">
          <h4>📊 當前評估數值</h4>
          <div style="background: #d4edda; padding: 12px; border-radius: 8px;">
            MMSE: ${mmse} | MAS: ${mas} | MI-UL: ${mi} | TCT: ${tct}
          </div>
        </div>

        <div class="protocol-section">
          <h4>💡 臨床解讀</h4>
          <ul>
            <li>根據評估結果，患者目前不需要使用 上肢訓練評估系統系統</li>
            <li>可能原因：功能水平已足夠良好，或需要其他形式的復健訓練</li>
            <li>建議諮詢治療師選擇適合的替代復健方案</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>🔄 建議替代方案</h4>
          <ul>
            <li>傳統物理治療與職能治療</li>
            <li>日常生活功能訓練（ADL/IADL）</li>
            <li>社區復健計畫</li>
            <li>居家自主訓練指導</li>
          </ul>
        </div>

        <div class="protocol-section">
          <h4>📞 後續建議</h4>
          <ul>
            <li>定期追蹤功能變化</li>
            <li>必要時重新評估訓練需求</li>
            <li>與醫療團隊討論最適合的復健策略</li>
          </ul>
        </div>
      `;
      break;

    default:
      html = "目前無法提供具體訓練建議，請確認評估資料完整性。";
  }

  box.innerHTML = html;
}

// =============================
// ✅ 查詢下一位（刷新頁面）
// =============================
function searchNextPatient() {
  // 清空所有輸入和顯示
  document.getElementById("idn").value = "";
  document.getElementById("patientInfo").innerText = "";
  
  // 隱藏所有卡片
  document.getElementById("indicatorCard").style.display = "none";
  document.getElementById("mainContentCard").style.display = "none";
  document.getElementById("nextPatientCard").style.display = "none";
  
  // 重置 protocol 選擇器
  document.getElementById("protocolSelector").style.display = "none";
  document.getElementById("protocolSelector").innerHTML = "";
  
  // 重置資料
  currentValues = {};
  currentProtocols = [];
  selectedProtocol = null;
  
  // 重新渲染空表格
  renderEmptyTable();
  
  // 重置內容區域
  document.getElementById("protocolContent").innerHTML = `
    <div style="text-align: center; padding: 40px; color: #666;">
      <p>請選擇訓練方案以查看詳細內容</p>
    </div>
  `;
  
  // 隱藏載入狀態（如果有）
  showLoadingState(false);
  
  // 移除通知（如果有）
  const notification = document.querySelector(".notification");
  if (notification) notification.remove();
  
  // 焦點回到輸入框
  document.getElementById("idn").focus();
  
  showNotification("已重置查詢，請輸入下一位病人的ID", "info");
}                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  