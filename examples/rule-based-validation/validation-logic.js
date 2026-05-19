// =============================
// ClinicalRules 業務邏輯 - 科別處理
// =============================

// =============================
// 選擇科別
// =============================
async function selectDept(deptCode) {
  ClinicalRules.currentDept = deptCode;
  console.log("📌 選擇科別:", deptCode);

  // 高亮選中的科別
  document.querySelectorAll("#deptPills .dept-btn").forEach(btn => {
    if (btn.dataset.deptCode === deptCode) {
      btn.classList.add("active");
    } else {
      btn.classList.remove("active");
    }
  });

  // 根據科別顯示對應內容
  switch(deptCode) {
    case "04": // Pediatrics
      await renderPediatricEligible();
      break;
    case "05": // Obstetrics
      await renderObgynEligible();
      break;
    case "01": // General Practice
      await renderFamilyMedicineEligible();
      break;
    case "85": // Oncology(癌症篩檢)
      await renderCancerScreeningEligible();
      break;
    default:
      showNotification("此科別功能開發中", "info");
      showCard("eligibleCard", false);
      showCard("historyCard", false);
  }
}

// =============================
// Pediatrics - 看月齡
// =============================
async function renderPediatricEligible() {
  console.log("👶 渲染Pediatrics檢查項目");
  const dept = ClinicalRules.rules.find(d => d.deptCode === "04");
  if (!dept) {
    showNotification("找不到Pediatrics規則", "error");
    return;
  }

  const ageM = ClinicalRules.patientAgeMonths ?? 0;
  const canDo = dept.procedureRules.filter(rule => {
    return (rule.minMonths == null || ageM >= rule.minMonths) &&
           (rule.maxMonths == null || ageM <= rule.maxMonths);
  });

  const listBox = document.getElementById("eligibleList");
  listBox.innerHTML = "";
  
  if (canDo.length === 0) {
    listBox.innerHTML = "<p class='text-gray-500'>目前月齡沒有符合的childrenpreventive care項目</p>";
  } else {
    canDo.forEach(rule => {
      const btn = document.createElement("button");
      btn.className = "procedure-btn";
      btn.textContent = rule.code + (rule._note ? ` - ${rule._note}` : "");
      btn.onclick = () => checkHistory(rule);
      listBox.appendChild(btn);
    });
  }

  document.getElementById("eligibleTitle").textContent = "3️⃣ 當前可做的childrenpreventive care項目";
  document.getElementById("contextInfo").textContent = `月齡:${ageM} 個月,符合 ${canDo.length} 項檢查`;
  showCard("eligibleCard", true);
  
  await delay(200);
  clearHistory();
  console.log(`✅ Pediatrics檢查項目已顯示,共 ${canDo.length} 項`);
}

// =============================
// Obstetrics - 看孕週
// =============================
async function renderObgynEligible() {
  console.log("🤰 渲染Obstetrics檢查項目");
  const dept = ClinicalRules.rules.find(d => d.deptCode === "05");
  if (!dept) {
    showNotification("找不到Obstetrics規則", "error");
    return;
  }

  if (!ClinicalRules.currentPatient) {
    showNotification("請先選擇病人", "error");
    return;
  }

  if (ClinicalRules.currentPatient.gender !== "female") {
    showNotification("此服務限女性且須有本胎懷孕紀錄", "error");
    showCard("eligibleCard", false);
    showCard("historyCard", false);
    return;
  }

  const pregInfo = await findCurrentPregnancy(ClinicalRules.currentPatient.id);
  if (!pregInfo) {
    document.getElementById("eligibleList").innerHTML = 
      "<p class='text-red-500'>⚠️ 查不到本胎懷孕 Condition (77386006)</p>";
    document.getElementById("eligibleTitle").textContent = "3️⃣ 當前可做的孕產項目";
    document.getElementById("contextInfo").textContent = "未檢測到懷孕狀態";
    showCard("eligibleCard", true);
    clearHistory();
    return;
  }

  const gw = pregInfo.gestWeek;
  ClinicalRules.patientGestWeek = gw;
  console.log(`✅ 孕週: ${gw} 週`);

  const canDo = dept.procedureRules.filter(rule => {
    const inMain = (rule.minWeek == null || gw >= rule.minWeek) &&
                   (rule.maxWeek == null || gw <= rule.maxWeek);
    let inAlt = false;
    if (rule.alternativeWeeks && rule.alternativeWeeks.length >= 2) {
      inAlt = (gw >= rule.alternativeWeeks[0] && gw <= rule.alternativeWeeks[1]);
    }
    return inMain || inAlt;
  });

  const listBox = document.getElementById("eligibleList");
  listBox.innerHTML = "";
  
  if (canDo.length === 0) {
    listBox.innerHTML = "<p class='text-gray-500'>目前孕週沒有符合的產檢項目</p>";
  } else {
    canDo.forEach(rule => {
      const inMain = (rule.minWeek == null || gw >= rule.minWeek) &&
                     (rule.maxWeek == null || gw <= rule.maxWeek);
      const inAlt = rule.alternativeWeeks &&
                    rule.alternativeWeeks.length >= 2 &&
                    (gw >= rule.alternativeWeeks[0] && gw <= rule.alternativeWeeks[1]);

      let displayText = "";
      if (rule.altVisitCode && rule.altVisitCode !== rule.code) {
        displayText = `${rule.code} / ${rule.altVisitCode} - ${rule.display || ""}`;
      } else {
        displayText = `${rule.code} - ${rule.display || ""}`;
      }
      if (inAlt && !inMain) {
        displayText += ` (替代時機)`;
      }

      const btn = document.createElement("button");
      btn.className = "procedure-btn";
      btn.textContent = displayText;
      btn.onclick = () => checkHistory(rule);
      listBox.appendChild(btn);
    });
  }

  document.getElementById("eligibleTitle").textContent = "3️⃣ 當前可做的孕產項目";
  document.getElementById("contextInfo").textContent = `目前孕週:第 ${gw} 週,符合 ${canDo.length} 項產檢`;
  showCard("eligibleCard", true);
  
  await delay(200);
  clearHistory();
  console.log(`✅ Obstetrics檢查項目已顯示,共 ${canDo.length} 項`);
}

// =============================
// General Practice - 成人preventive care
// =============================
async function renderFamilyMedicineEligible() {
  console.log("👨‍⚕️ 渲染General Practice檢查項目");
  const dept = ClinicalRules.rules.find(d => d.deptCode === "01");
  if (!dept) {
    showNotification("找不到General Practice規則", "error");
    return;
  }

  const ageY = ClinicalRules.patientAgeYears ?? 0;
  const canDo = [];

  for (const rule of dept.procedureRules) {
    const ageValid = (rule.minAge == null || ageY >= rule.minAge) &&
                     (rule.maxAge == null || ageY <= rule.maxAge);
    if (!ageValid) continue;

    let specialValid = true;
    if (rule.polioConditionCode && !ClinicalRules.patientHasPolio) {
      specialValid = false;
    }
    if (rule.taiwanEthnicity && !ClinicalRules.taiwanEthnicity) {
      specialValid = false;
    }
    if (specialValid) {
      canDo.push(rule);
    }
  }

  const listBox = document.getElementById("eligibleList");
  listBox.innerHTML = "";
  
  if (canDo.length === 0) {
    listBox.innerHTML = "<p class='text-gray-500'>目前年齡沒有符合的成人preventive care項目</p>";
  } else {
    canDo.forEach(rule => {
      const btn = document.createElement("button");
      btn.className = "procedure-btn";
      let displayText = rule.code;
      if (rule.display) displayText += ` - ${rule.display}`;
      if (rule._note) displayText += ` (${rule._note})`;
      btn.textContent = displayText;
      btn.onclick = () => checkHistory(rule);
      listBox.appendChild(btn);
    });
  }

  document.getElementById("eligibleTitle").textContent = "3️⃣ 當前可做的成人preventive care項目";
  let contextText = `年齡:${ageY} 歲,符合 ${canDo.length} 項檢查`;
  if (ClinicalRules.patientHasPolio) contextText += " (小兒麻痺)";
  if (ClinicalRules.taiwanEthnicity) contextText += " (原住民)";
  document.getElementById("contextInfo").textContent = contextText;
  showCard("eligibleCard", true);
  
  await delay(200);
  clearHistory();
  console.log(`✅ General Practice檢查項目已顯示,共 ${canDo.length} 項`);
}

// =============================
// 癌症篩檢
// =============================
async function renderCancerScreeningEligible() {
  console.log("🎗️ 渲染癌症篩檢項目");
  const dept = ClinicalRules.rules.find(d => d.deptCode === "85");
  if (!dept) {
    showNotification("找不到癌症篩檢規則", "error");
    return;
  }

  const patient = ClinicalRules.currentPatient;
  const filtered = dept.procedureRules.filter(rule => isRuleEligibleForPatient(rule, patient));

  const listBox = document.getElementById("eligibleList");
  listBox.innerHTML = "";
  
  if (filtered.length === 0) {
    listBox.innerHTML = "<p class='text-gray-500'>目前沒有符合此病人條件的癌症篩檢項目</p>";
  } else {
    filtered.forEach(rule => {
      const btn = document.createElement("button");
      btn.className = "procedure-btn";
      let displayText = rule.code;
      if (rule.display) displayText += ` - ${rule.display}`;
      btn.textContent = displayText;
      btn.onclick = () => checkHistory(rule);
      listBox.appendChild(btn);
    });
  }

  document.getElementById("eligibleTitle").textContent = "3️⃣ 當前可做的癌症篩檢項目";
  document.getElementById("contextInfo").textContent = `共 ${filtered.length} 項,依Example Health Agencypreventive care補助表整理`;
  showCard("eligibleCard", true);
  
  await delay(200);
  clearHistory();
  console.log(`✅ 癌症篩檢項目已顯示,共 ${filtered.length} 項`);
}

// =============================
// 癌症篩檢規則條件判斷
// =============================
function isRuleEligibleForPatient(rule, patient) {
  if (!patient) return true;
  const age = ClinicalRules.patientAgeYears;
  const sex = patient.gender;

  if (rule.sex && rule.sex !== "any") {
    if (!sex || sex !== rule.sex) return false;
  }
  
  if (rule.ageExact) {
    if (typeof age !== "number") return false;
    if (age !== rule.ageExact) return false;
  } else {
    if (rule.ageMin && typeof age === "number" && age < rule.ageMin) return false;
    if (rule.ageMax && typeof age === "number" && age > rule.ageMax) return false;
  }
  
  return true;
}

// =============================
// 查找當前懷孕 Condition
// =============================
async function findCurrentPregnancy(patientId) {
  try {
    const url = `${ClinicalRules.FHIR_BASE}/Condition?patient=${patientId}&code=77386006&_sort=-onset-date`;
    const headers = getAuthHeader();
    const res = await fetch(url, { headers });
    const bundle = await res.json();
    
    if (!bundle.entry || bundle.entry.length === 0) return null;

    const cond = bundle.entry[0].resource;
    if (cond.onsetDateTime) {
      const gestWeek = calcGestWeek(cond.onsetDateTime);
      console.log(`✅ 檢測到懷孕,孕週: ${gestWeek}`);
      return { gestWeek };
    }
    return null;
  } catch (error) {
    console.error("❌ 查詢懷孕條件失敗:", error);
    return null;
  }
}

// =============================
// 查詢既往紀錄
// =============================
async function checkHistory(rule) {
  console.log("📜 查詢既往紀錄:", rule.code);
  if (!ClinicalRules.currentPatient) return;
  const patientId = ClinicalRules.currentPatient.id;

  const code = rule.code;
  const alt = rule.altVisitCode;
  const allRecords = [];

  // 查詢 Procedure - 主碼
  const p1Url = `${ClinicalRules.FHIR_BASE}/Procedure?subject=Patient/${patientId}&code=${encodeURIComponent(code)}&_sort=-date`;
  const p1 = await fetch(p1Url, { headers: getAuthHeader() }).then(r => r.json()).catch(e => { console.error(e); return {}; });
  collectProcBundle(p1, code, allRecords);

  // 查詢 Procedure - 副碼
  if (alt && alt !== code) {
    const p2Url = `${ClinicalRules.FHIR_BASE}/Procedure?subject=Patient/${patientId}&code=${encodeURIComponent(alt)}&_sort=-date`;
    const p2 = await fetch(p2Url, { headers: getAuthHeader() }).then(r => r.json()).catch(e => { console.error(e); return {}; });
    collectProcBundle(p2, alt, allRecords);
  }

  // 如果沒有 Procedure 就找 ServiceRequest
  if (allRecords.length === 0) {
    const s1Url = `${ClinicalRules.FHIR_BASE}/ServiceRequest?subject=Patient/${patientId}&code=${encodeURIComponent(code)}&_sort=-date`;
    const s1 = await fetch(s1Url, { headers: getAuthHeader() }).then(r => r.json()).catch(e => { console.error(e); return {}; });
    collectSRBundle(s1, code, allRecords);

    if (alt && alt !== code) {
      const s2Url = `${ClinicalRules.FHIR_BASE}/ServiceRequest?subject=Patient/${patientId}&code=${encodeURIComponent(alt)}&_sort=-date`;
      const s2 = await fetch(s2Url, { headers: getAuthHeader() }).then(r => r.json()).catch(e => { console.error(e); return {}; });
      collectSRBundle(s2, alt, allRecords);
    }
  }

  console.log(`✅ 找到 ${allRecords.length} 筆紀錄`);

  // 判斷是否有近期重複
  const hasRecentDuplicate = checkRecentDuplicate(allRecords, rule);

  renderHistory(rule, allRecords, hasRecentDuplicate);
}

// =============================
// 收集 Procedure 紀錄
// =============================
function collectProcBundle(bundle, code, outArr) {
  if (!bundle || !bundle.entry) return;
  bundle.entry.forEach(e => {
    const r = e.resource;
    const date = r.performedDateTime || (r.performedPeriod && r.performedPeriod.start) || "(無日期)";
    const org = r.performer && r.performer[0] && r.performer[0].actor ? r.performer[0].actor.display : "";
    outArr.push({
      type: "Procedure",
      code,
      date,
      org
    });
  });
}

// =============================
// 收集 ServiceRequest 紀錄
// =============================
function collectSRBundle(bundle, code, outArr) {
  if (!bundle || !bundle.entry) return;
  bundle.entry.forEach(e => {
    const r = e.resource;
    const date = r.authoredOn || r.occurrenceDateTime || "(無日期)";
    const org = r.requester ? r.requester.display : "";
    outArr.push({
      type: "ServiceRequest",
      code,
      date,
      org
    });
  });
}

// =============================
// 檢查近期重複
// =============================
function checkRecentDuplicate(records, rule) {
  if (!records || records.length === 0) return false;

  const now = new Date();
  let checkMonths = 6; // 預設6個月

  // General Practice有 frequencyYears
  if (ClinicalRules.currentDept === "01" && rule.frequencyYears) {
    checkMonths = rule.frequencyYears * 12;
  }

  // 癌症篩檢有 interval
  if (ClinicalRules.currentDept === "85") {
    if (rule.intervalYear) {
      checkMonths = rule.intervalYear * 12;
    } else if (rule.intervalType === "once") {
      return records.length > 0;
    } else if (rule.intervalRules) {
      const age = ClinicalRules.patientAgeYears;
      let intervalYear = 1;
      for (const ir of rule.intervalRules) {
        if ((ir.ageMin == null || age >= ir.ageMin) &&
            (ir.ageMax == null || age <= ir.ageMax)) {
          intervalYear = ir.intervalYear;
          break;
        }
      }
      checkMonths = intervalYear * 12;
    }
  }

  const checkDate = new Date(now.getFullYear(), now.getMonth() - checkMonths, now.getDate());
  const recentRecords = records.filter(rec => {
    if (!rec.date || rec.date === "(無日期)") return false;
    const rd = new Date(rec.date);
    return rd >= checkDate;
  });

  return recentRecords.length > 0;
}

// =============================
// 顯示既往紀錄
// =============================
function renderHistory(rule, records, hasRecentDuplicate) {
  const body = document.getElementById("historyBody");
  body.innerHTML = "";

  const title = document.getElementById("historyTitle");
  title.textContent = `4️⃣ ${rule.code} 既往紀錄`;

  if (hasRecentDuplicate) {
    body.innerHTML += `
      <div class="p-4 bg-yellow-100 border-l-4 border-yellow-500 rounded-lg">
        <p class="text-yellow-800 font-medium">⚠️ 近期已有同項目紀錄</p>
        <p class="text-yellow-700 text-sm mt-1">請確認是否符合補助間隔</p>
      </div>
    `;
  }

  if (!records || records.length === 0) {
    body.innerHTML += `<p class="text-gray-500">查無既往紀錄</p>`;
  } else {
    records.sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    records.forEach(rec => {
      body.innerHTML += `
        <div class="p-4 border border-gray-200 rounded-lg hover:bg-gray-50 transition">
          <div class="flex justify-between items-start">
            <div class="flex-1">
              <div class="font-medium text-gray-800">${rec.date}</div>
              <div class="text-gray-700 text-sm mt-1">${rec.type}: ${rec.code}</div>
              ${rec.org ? `<div class="text-gray-500 text-sm mt-1">${rec.org}</div>` : ''}
            </div>
          </div>
        </div>
      `;
    });
  }

  showCard("historyCard", true);
  
  // 滾動到歷史卡片
  setTimeout(() => {
    document.getElementById("historyCard").scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, 100);
  
  console.log("✅ 既往紀錄已顯示");
}

// =============================
// 清除歷史紀錄顯示
// =============================
function clearHistory() {
  showCard("historyCard", false);
  document.getElementById("historyBody").innerHTML = "";
}