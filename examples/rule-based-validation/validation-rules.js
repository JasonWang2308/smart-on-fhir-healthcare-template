// =============================
// Clinical Rules檢查規則配置
// =============================

const ClinicalRules = {
  FHIR_BASE: "",
  rules: [],
  currentPatient: null,
  currentDept: null,
  patientAgeMonths: null,
  patientAgeYears: null,
  patientGestWeek: null,
  patientHasPolio: false,
  taiwanEthnicity: false
};

// =============================
// 載入規則檔案
// =============================
async function loadRules() {
  try {
    console.log("📦 開始載入 rules.json");
    const response = await fetch("rules.json");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    ClinicalRules.rules = await response.json();
    console.log("✅ 已載入 ClinicalRules 規則,共", ClinicalRules.rules.length, "個科別");
    console.log("📋 科別列表:", ClinicalRules.rules.map(d => d.deptDisplay));
  } catch (error) {
    console.error("❌ 載入規則失敗:", error);
    showNotification("無法載入規則檔案,請確認 rules.json 存在", "error");
  }
}

// =============================
// 初始化 FHIR_BASE
// =============================
(function initFhirBase() {
  // 優先使用 SMART launch 動態帶入的 ISS（來自 EHR）
  const dynamicIss = localStorage.getItem('fhir_iss');
  if (dynamicIss) {
    ClinicalRules.FHIR_BASE = dynamicIss;
    console.log("✅ FHIR_BASE (from SMART launch):", ClinicalRules.FHIR_BASE);
  } else if (typeof CONFIG !== 'undefined' && CONFIG.FHIR_BASE) {
    ClinicalRules.FHIR_BASE = CONFIG.FHIR_BASE;
    console.log("✅ FHIR_BASE (from CONFIG):", ClinicalRules.FHIR_BASE);
  } else {
    ClinicalRules.FHIR_BASE = "https://launch.smarthealthit.org/v/r4/fhir";
    console.warn("⚠️ 使用預設 FHIR_BASE:", ClinicalRules.FHIR_BASE);
  }
})();

// =============================
// 取得 Authorization Header
// =============================
function getAuthHeader() {
  const headers = {
    "Accept": "application/fhir+json"
  };

  const oauthToken = localStorage.getItem("access_token");
  if (oauthToken) {
    headers["Authorization"] = `Bearer ${oauthToken}`;
  } else {
    console.warn("⚠️ 未找到 SMART access token");
  }

  return headers;
}

// =============================
// 由 SMART Launch context 直接載入病人
// =============================
async function loadPatientByFhirId(fhirId) {
  const id = fhirId.replace(/^Patient\//, '');
  const url = `${ClinicalRules.FHIR_BASE}/Patient/${id}`;

  try {
    const res = await fetch(url, { headers: getAuthHeader() });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const patient = await res.json();

    ClinicalRules.currentPatient = patient;
    const ageMonths = calcAgeMonths(patient.birthDate);
    ClinicalRules.patientAgeMonths = ageMonths;
    ClinicalRules.patientAgeYears = Math.floor(ageMonths / 12);

    await checkPolioCondition(patient.id);
    checkTaiwanEthnicity(patient);
    displayPatientInfo(patient, ageMonths);

    showCard("encounterCard", true);
    await loadEncounters(patient.id);
    await delay(300);
    renderDeptSelector();
    showCard("deptCard", true);

    console.log("✅ 由 SMART context 載入病人:", patient.id);
  } catch (error) {
    console.error("❌ 載入 SMART 病人失敗:", error);
    showNotification("無法載入 EHR 病人資料，請手動輸入查詢", "error");
  }
}

// =============================
// 工具函數 - 計算年齡月數
// =============================
function calcAgeMonths(birthDateStr) {
  if (!birthDateStr) return 0;
  const birth = new Date(birthDateStr);
  const now = new Date();
  let months = (now.getFullYear() - birth.getFullYear()) * 12 + (now.getMonth() - birth.getMonth());
  if (now.getDate() < birth.getDate()) {
    months -= 1;
  }
  return months;
}

// =============================
// 工具函數 - 計算孕週
// =============================
function calcGestWeek(onsetDateStr) {
  const start = new Date(onsetDateStr);
  const now = new Date();
  const diffMs = now - start;
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const gw = Math.floor(diffDays / 7);
  return gw;
}

// =============================
// 工具函數 - 格式化年齡顯示
// =============================
function formatAgeDisplay(months) {
  if (months < 12) {
    return `${months} 個月`;
  } else {
    const years = Math.floor(months / 12);
    const remainMonths = months % 12;
    return remainMonths > 0 ? `${years} 歲 ${remainMonths} 個月` : `${years} 歲`;
  }
}

// =============================
// 工具函數 - 取得病人姓名
// =============================
function getPatientName(patient) {
  if (!patient) return "";
  if (patient.name && patient.name.length > 0) {
    return patient.name[0].text || patient.name[0].family || "(無名)";
  }
  return "(無名)";
}

// =============================
// 延遲函數
// =============================
function delay(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// =============================
// 查詢病人 - 支援多種 identifier（符合 TW Core IG 規範）
// =============================
async function searchPatient() {
  const pid = document.getElementById("pidInput").value.trim();
  if (!pid) {
    showNotification("請先輸入病人National ID / Insurance Card No.", "error");
    return;
  }

  console.log("🔍 開始查詢病人:", pid);

  // 根據 TW Core IG (Taiwan Core Implementation Guide) 定義的 identifier system
  // 參考: https://twcore.example-health-authority.org/ig/twcore/StructureDefinition-Patient-twcore.html
  const trySystems = [
    {
      system: "http://www.example-civil-registry.org/",                   // National ID No. (National ID) - TW Core IG 官方規範
      type: "NNxxx",                                       // Identifier Type: National Person Identifier
      display: "National ID No."
    },
    {
      system: "http://www.example-health-agency.org/",                   // Insurance Card No. (NHI Card Number)
      type: "NI",                                          // Identifier Type: National Insurance Number
      display: "Insurance Card No."
    },
    {
      system: "http://www.immigration.gov.tw",             // 居留證號碼 (Resident Certificate) - TW Core IG 規範
      type: "PRC",                                         // Identifier Type: Permanent Resident Card Number
      display: "居留證號"
    },
    {
      system: "http://hl7.org/fhir/sid/passport-TWN",      // 護照號碼 (Passport) - TW Core IG 規範
      type: "PPN",                                         // Identifier Type: Passport Number
      display: "護照號碼"
    }
  ];

  let patient = null;
  let foundSystem = null;

  for (const identifierDef of trySystems) {
    const url = `${ClinicalRules.FHIR_BASE}/Patient?identifier=${encodeURIComponent(identifierDef.system)}|${encodeURIComponent(pid)}`;
    const headers = getAuthHeader();

    console.log(`🔍 嘗試查詢 ${identifierDef.display}: ${identifierDef.system}`);

    try {
      const res = await fetch(url, { headers });

      if (!res.ok) {
        console.warn(`⚠️ HTTP ${res.status}: ${res.statusText}`);
        continue;
      }

      const bundle = await res.json();

      if (bundle.entry && bundle.entry.length > 0) {
        patient = bundle.entry[0].resource;
        foundSystem = identifierDef;
        console.log(`✅ 在 ${identifierDef.display} (${identifierDef.system}) 找到病人`, patient);
        break;
      } else {
        console.log(`ℹ️ 在 ${identifierDef.display} 未找到病人`);
      }
    } catch (error) {
      console.error(`❌ 查詢 ${identifierDef.display} 時發生錯誤:`, error);
    }
  }

  if (!patient) {
    document.getElementById("patientInfo").innerHTML = "<p class='text-red-500'>❌ 查無此病人</p>";
    showNotification("查無此病人,請確認National ID、Insurance Card No.、居留證號或護照號碼", "error");
    ClinicalRules.currentPatient = null;
    return;
  }

  console.log(`✅ 成功使用 ${foundSystem.display} 找到病人`);

  ClinicalRules.currentPatient = patient;
  const ageMonths = calcAgeMonths(patient.birthDate);
  ClinicalRules.patientAgeMonths = ageMonths;
  ClinicalRules.patientAgeYears = Math.floor(ageMonths / 12);

  console.log("📊 病人年齡:", ClinicalRules.patientAgeYears, "歲", ageMonths % 12, "個月");

  // 檢查小兒麻痺和原住民
  await checkPolioCondition(patient.id);
  checkTaiwanEthnicity(patient);

  displayPatientInfo(patient, ageMonths);

  // 先顯示就醫紀錄卡片
  showCard("encounterCard", true);
  await loadEncounters(patient.id);

  // 延遲後顯示科別選擇
  await delay(300);
  renderDeptSelector();
  showCard("deptCard", true);

  console.log("✅ 病人查詢流程完成");
}

// =============================
// 顯示病人資訊
// =============================
function displayPatientInfo(patient, ageMonths) {
  const ageDisplay = formatAgeDisplay(ageMonths);
  const info = [];
  
  info.push(`<strong>姓名:</strong>${getPatientName(patient)}`);
  info.push(`<strong>性別:</strong>${patient.gender === 'male' ? '男' : patient.gender === 'female' ? '女' : patient.gender || "-"}`);
  if (patient.birthDate) info.push(`<strong>生日:</strong>${patient.birthDate} (${ageDisplay})`);
  if (ClinicalRules.patientHasPolio) info.push(`<strong>小兒麻痺:</strong>是`);
  if (ClinicalRules.taiwanEthnicity) info.push(`<strong>原住民:</strong>是`);
  
  document.getElementById("patientInfo").innerHTML = info.join("　");
  showNotification(`✅ 成功找到病人: ${getPatientName(patient)}`, "success");
}

// =============================
// 檢查小兒麻痺 Condition
// =============================
async function checkPolioCondition(patientId) {
  try {
    const url = `${ClinicalRules.FHIR_BASE}/Condition?patient=${patientId}&code=G14`;
    const headers = getAuthHeader();
    const res = await fetch(url, { headers });
    const bundle = await res.json();
    ClinicalRules.patientHasPolio = (bundle.entry && bundle.entry.length > 0);
    
    if (ClinicalRules.patientHasPolio) {
      console.log("✅ 檢測到小兒麻痺條件");
    }
  } catch (error) {
    console.error("❌ 查詢小兒麻痺條件失敗:", error);
    ClinicalRules.patientHasPolio = false;
  }
}

// =============================
// 檢查原住民 Extension
// =============================
function checkTaiwanEthnicity(patient) {
  try {
    if (patient.extension) {
      const ethnicityExt = patient.extension.find(ext =>
        ext.url === "http://hl7.org.tw/fhir/StructureDefinition/taiwan-ethnicity"
      );
      
      if (ethnicityExt && ethnicityExt.valueCodeableConcept) {
        const coding = ethnicityExt.valueCodeableConcept.coding;
        if (coding && coding.length > 0) {
          ClinicalRules.taiwanEthnicity = (coding[0].code === "01");
          if (ClinicalRules.taiwanEthnicity) {
            console.log("✅ 檢測到原住民身分");
          }
          return;
        }
      }
    }
    ClinicalRules.taiwanEthnicity = false;
  } catch (error) {
    console.error("❌ 檢查原住民身分失敗:", error);
    ClinicalRules.taiwanEthnicity = false;
  }
}

// =============================
// 載入近期就醫紀錄
// =============================
async function loadEncounters(patientId) {
  try {
    const oneYearAgo = new Date();
    oneYearAgo.setFullYear(oneYearAgo.getFullYear() - 1);
    const dateStr = oneYearAgo.toISOString().split('T')[0];

    const url = `${ClinicalRules.FHIR_BASE}/Encounter?patient=${patientId}&date=ge${dateStr}&_sort=-date&_count=10`;
    const headers = getAuthHeader();
    const res = await fetch(url, { headers });
    const bundle = await res.json();

    const list = document.getElementById("encounterList");

    if (!bundle.entry || bundle.entry.length === 0) {
      list.innerHTML = "<p class='text-gray-500'>查無近期就醫紀錄</p>";
      return;
    }

    let html = "";
    bundle.entry.forEach(entry => {
      const enc = entry.resource;
      const date = enc.period ? (enc.period.start || "無日期") : "無日期";
      const hosp = enc.serviceProvider ? enc.serviceProvider.display : "未知醫療機構";
      const type = enc.type && enc.type[0] ? enc.type[0].text : "一般就診";

      html += `
        <div class="p-3 border border-gray-200 rounded-lg hover:bg-gray-50 transition">
          <div class="font-medium text-gray-800">${date} - ${type}</div>
          <div class="text-gray-600 text-sm">${hosp}</div>
        </div>
      `;
    });
    
    list.innerHTML = html;
    console.log(`✅ 載入 ${bundle.entry.length} 筆就醫紀錄`);
  } catch (error) {
    console.error("❌ 查詢就醫紀錄失敗:", error);
    document.getElementById("encounterList").innerHTML = "<p class='text-gray-500'>查詢就醫紀錄失敗</p>";
  }
}

// =============================
// 渲染科別選擇器
// =============================
function renderDeptSelector() {
  const box = document.getElementById("deptPills");
  box.innerHTML = "";
  
  if (!ClinicalRules.rules || ClinicalRules.rules.length === 0) {
    box.innerHTML = "<p class='text-gray-500'>規則載入中...</p>";
    console.warn("⚠️ 規則尚未載入");
    return;
  }
  
  ClinicalRules.rules.forEach(dept => {
    const btn = document.createElement("button");
    btn.className = "dept-btn";
    btn.textContent = dept.deptDisplay || dept.deptCode;
    btn.dataset.deptCode = dept.deptCode;
    btn.onclick = () => selectDept(dept.deptCode);
    box.appendChild(btn);
  });
  
  console.log("✅ 科別選擇器已渲染,共", ClinicalRules.rules.length, "個科別");
}