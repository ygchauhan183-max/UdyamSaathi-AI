const FORBIDDEN_KEYS = new Set([
  "password_hash",
  "password",
  "email_verify_token_hash",
  "email_verify_expires_at",
  "csrf_token",
  "secret_key",
  "gemini_api_key",
  "smtp_pass",
  "smtp_user",
  "session_token",
]);

function scrubSensitiveKeys(value) {
  if (Array.isArray(value)) {
    return value.map(scrubSensitiveKeys);
  }
  if (value && typeof value === "object") {
    const clean = {};
    for (const [k, v] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(String(k).toLowerCase())) continue;
      clean[k] = scrubSensitiveKeys(v);
    }
    return clean;
  }
  return value;
}

export function stripMarkdown(raw) {
  if (raw === null || raw === undefined) return "";
  let text = String(raw);
  text = text.replace(/```[a-zA-Z]*\s*/g, "").replace(/```/g, "");
  text = text.replace(/\*{1,3}([^*\n]+)\*{1,3}/g, "$1");
  text = text.replace(/(^|\s)#{1,6}\s+/g, "$1");
  text = text.replace(/\*\*|\*|`/g, "");
  text = text.replace(/\[Unverified\s*\/\s*Estimate\]/gi, "Estimate / Unverified");
  text = text.replace(/\n{3,}/g, "\n\n");
  return text.trim();
}

function escapeHtml(raw) {
  return String(raw ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateStamp(isoString) {
  const d = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(d.getTime())) return new Date().toISOString().slice(0, 10);
  return d.toISOString().slice(0, 10);
}

function formatReadableDate(isoString, lang) {
  if (!isoString) return "-";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return String(isoString);
  try {
    return d.toLocaleString(lang === "hi" ? "hi-IN" : "en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return d.toISOString().slice(0, 16).replace("T", " ");
  }
}

function formatInr(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return "₹0";
  return `₹${num.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
}

function getLabels(lang) {
  const isHi = lang === "hi";
  return {
    appTitle: isHi ? "उद्यमसाथी AI — व्यापार रिपोर्ट" : "UdyamSaathi AI — Business Report",
    tagline: isHi
      ? "आपका हमेशा साथ देने वाला AI सह-संस्थापक"
      : "Your Always-On AI Co-Founder",
    exportedOn: isHi ? "निर्यात तिथि" : "Exported on",
    emptySection: isHi ? "अभी कोई जानकारी दर्ज नहीं की गई है।" : "No entries added yet.",
    sec1: isHi ? "1. संस्थापक प्रोफाइल और खाता स्थिति" : "1. Founder Profile & Account Status",
    sec2: isHi ? "2. व्यवसाय योजना और कार्य सूची" : "2. Business Plan & Action Checklist",
    sec3: isHi ? "3. लागत और ब्रेक-ईवन गणनाएं" : "3. Cost & Break-Even Calculations",
    sec4: isHi ? "4. ग्राहक सत्यापन साक्षात्कार" : "4. Customer Validation Interviews",
    sec5: isHi ? "5. फंड व नियम (योजना चेकलिस्ट)" : "5. Fund & Comply Checklist",
    sec6: isHi ? "6. दैनिक संचालन (खाता बही, स्टॉक, कार्य)" : "6. Daily Operations (Ledger, Stock & Tasks)",
    sec7: isHi ? "7. हाल की साथी AI चैट झलकियां" : "7. Recent Saathi AI Chat Highlights",
    name: isHi ? "नाम" : "Name",
    accountType: isHi ? "खाता प्रकार" : "Account Type",
    guest: isHi ? "गेस्ट डेमो सत्र" : "Guest Demo Mode",
    registered: isHi ? "पंजीकृत खाता" : "Registered Account",
    email: isHi ? "ईमेल" : "Email",
    emailStatus: isHi ? "ईमेल स्थिति" : "Email Status",
    verified: isHi ? "सत्यापित" : "Verified",
    unverified: isHi ? "असत्यापित" : "Unverified",
    businessName: isHi ? "व्यवसाय का नाम" : "Business Name",
    category: isHi ? "श्रेणी" : "Category",
    location: isHi ? "शहर / राज्य" : "City / State",
    budget: isHi ? "शुरुआती बजट" : "Starting Budget",
    skills: isHi ? "कौशल / अनुभव" : "Skills",
    customers: isHi ? "लक्षित ग्राहक" : "Target Customers",
    stage: isHi ? "वर्तमान चरण" : "Stage",
    summary: isHi ? "सरल व्यवसाय सारांश" : "Simple Business Summary",
    pitch: isHi ? "2-वाक्य की संक्षिप्त पिच" : "2-Sentence Spoken Pitch",
    budgetNotes: isHi ? "बजट और तैयारी नोट्स" : "Budget & Setup Notes",
    checklist: isHi ? "कार्य सूची" : "Action Checklist",
    approval: isHi ? "समीक्षा स्थिति" : "Review Status",
    approved: isHi ? "उपयोगकर्ता द्वारा स्वीकृत" : "Reviewed & Approved by User",
    notApproved: isHi ? "समीक्षा लंबित" : "Pending Review",
    sellPrice: isHi ? "बिक्री मूल्य" : "Selling Price",
    varCost: isHi ? "प्रति यूनिट लागत" : "Variable Cost/Unit",
    fixedCost: isHi ? "निश्चित खर्च" : "Fixed Cost",
    marginPct: isHi ? "मार्जिन %" : "Margin %",
    marginAmt: isHi ? "मार्जिन/यूनिट" : "Margin/Unit",
    beUnits: isHi ? "ब्रेक-ईवन यूनिट" : "Break-Even Units",
    beRev: isHi ? "ब्रेक-ईवन बिक्री" : "Break-Even Revenue",
    notReachable: isHi ? "संभव नहीं" : "Not Reachable",
    customerQuote: isHi ? "ग्राहक जवाब / नोट्स" : "Customer quote / notes",
    status: isHi ? "स्थिति" : "Status",
    done: isHi ? "पूर्ण" : "Done",
    pending: isHi ? "बाकी" : "Pending",
    schemeReminder: isHi
      ? "नोट: योजनाएं स्नैपशॉट उदाहरण हैं — आवेदन से पहले आधिकारिक सरकारी पोर्टल या बैंक से अवश्य सत्यापित करें।"
      : "Note: Schemes listed are snapshots — verify current eligibility and deadlines on official portals or with a bank.",
    docsChecked: isHi ? "चेक किए गए दस्तावेज़" : "Documents checked",
    quizChecked: isHi ? "स्व-जांच पूर्ण" : "Self-check answered",
    ledgerTitle: isHi ? "आय-व्यय खाता बही" : "Income & Expense Ledger",
    totalIncome: isHi ? "कुल आय" : "Total Income",
    totalExpense: isHi ? "कुल खर्च" : "Total Expense",
    netBalance: isHi ? "शुद्ध शेष" : "Net Balance",
    income: isHi ? "आय" : "Income",
    expense: isHi ? "खर्च" : "Expense",
    date: isHi ? "तिथि" : "Date",
    item: isHi ? "विवरण" : "Item",
    amount: isHi ? "राशि" : "Amount",
    inventoryTitle: isHi ? "स्टॉक और इन्वेंटरी" : "Inventory & Stock",
    qty: isHi ? "मात्रा" : "Qty",
    lowStock: isHi ? "कम स्टॉक" : "Low Stock",
    okStock: isHi ? "पर्याप्त" : "OK",
    tasksTitle: isHi ? "दैनिक कार्य सूची" : "Daily Tasks",
    you: isHi ? "आप" : "You",
    saathi: isHi ? "साथी AI" : "Saathi AI",
    redactedNote: isHi ? "(सुरक्षा हेतु संवेदनशील जानकारी छिपाई गई)" : "(Sensitive info redacted for safety)",
    disclaimer: isHi
      ? "केवल योजना और मार्गदर्शन के लिए — योजनाओं, ऋण, और कानूनी या कर प्रक्रियाओं की पुष्टि आधिकारिक पोर्टल, बैंक या सीए (CA) से अवश्य करें।"
      : "For planning & guidance only — verify schemes, loans, and legal/tax steps with official portals, banks, or a CA.",
    notSet: isHi ? "दर्ज नहीं" : "Not specified",
  };
}

function normalizeReportData(rawData) {
  const safe = scrubSensitiveKeys(rawData || {});
  const user = safe.user || {};
  const primary = Array.isArray(safe.profiles) && safe.profiles.length > 0 ? safe.profiles[0] : {};
  const profile = primary.profile || {};
  const plans = Array.isArray(primary.business_plans) ? primary.business_plans : [];
  const plan = plans.length > 0 ? plans[0] : null;
  const snapshots = Array.isArray(primary.calculator_snapshots) ? primary.calculator_snapshots : [];
  const validations = Array.isArray(primary.validation_items) ? primary.validation_items : [];
  const ledger = Array.isArray(primary.ledger_entries) ? primary.ledger_entries : [];
  const totals = primary.ledger_totals || { total_income: 0, total_expense: 0, net_balance: 0 };
  const inventory = Array.isArray(primary.inventory_items) ? primary.inventory_items : [];
  const tasks = Array.isArray(primary.daily_tasks) ? primary.daily_tasks : [];
  const schemes = Array.isArray(safe.scheme_progress) ? safe.scheme_progress : [];
  const chatSessions = Array.isArray(safe.chat_sessions) ? safe.chat_sessions : [];
  const messages = chatSessions.flatMap((cs) => (Array.isArray(cs.messages) ? cs.messages : [])).slice(-12);

  return {
    exportedAt: safe.exported_at || new Date().toISOString(),
    user,
    profile,
    plan,
    snapshots,
    validations,
    ledger,
    totals,
    inventory,
    tasks,
    schemes,
    messages,
  };
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadJsonBackup(rawData) {
  const safe = scrubSensitiveKeys(rawData || {});
  const stamp = formatDateStamp(safe.exported_at);
  const blob = new Blob([JSON.stringify(safe, null, 2)], { type: "application/json;charset=utf-8" });
  triggerBlobDownload(blob, `UdyamSaathi-Backup-${stamp}.json`);
}

export function buildTxtReport(rawData, lang = "en") {
  const L = getLabels(lang);
  const d = normalizeReportData(rawData);
  const isHi = lang === "hi";
  const line = "=".repeat(56);
  const sub = "-".repeat(42);
  const out = [];

  out.push(line);
  out.push(L.appTitle);
  out.push(L.tagline);
  out.push(`${L.exportedOn}: ${formatReadableDate(d.exportedAt, lang)}`);
  out.push(line, "");

  // 1. Profile
  out.push(L.sec1, sub);
  out.push(`${L.name}: ${stripMarkdown(d.user.display_name) || L.notSet}`);
  out.push(`${L.accountType}: ${d.user.is_guest ? L.guest : L.registered}`);
  if (!d.user.is_guest) {
    out.push(`${L.email}: ${d.user.username_or_email || L.notSet}`);
    out.push(`${L.emailStatus}: ${d.user.email_verified ? L.verified : L.unverified}`);
  }
  out.push(`${L.businessName}: ${stripMarkdown(d.profile.business_name) || L.notSet}`);
  out.push(`${L.category}: ${d.profile.category || L.notSet}`);
  out.push(`${L.location}: ${stripMarkdown(d.profile.state_city) || L.notSet}`);
  out.push(`${L.budget}: ${formatInr(d.profile.budget_inr || 0)}`);
  out.push(`${L.skills}: ${stripMarkdown(d.profile.skills_summary) || L.notSet}`);
  out.push(`${L.customers}: ${stripMarkdown(d.profile.target_customers) || L.notSet}`);
  out.push(`${L.stage}: ${d.profile.stage || L.notSet}`, "");

  // 2. Plan
  out.push(L.sec2, sub);
  if (!d.plan || (!d.plan.summary_text && !d.plan.pitch_text && !d.plan.budget_notes && !(d.plan.action_checklist || []).length)) {
    out.push(L.emptySection, "");
  } else {
    out.push(`${L.summary}:`);
    out.push(stripMarkdown(d.plan.summary_text) || L.notSet, "");
    out.push(`${L.pitch}:`);
    out.push(stripMarkdown(d.plan.pitch_text) || L.notSet, "");
    out.push(`${L.budgetNotes}:`);
    out.push(stripMarkdown(d.plan.budget_notes) || L.notSet, "");
    out.push(`${L.checklist}:`);
    const list = Array.isArray(d.plan.action_checklist) ? d.plan.action_checklist : [];
    if (!list.length) {
      out.push(`  ${L.emptySection}`);
    } else {
      list.forEach((item) => {
        const mark = item.done ? "[✓]" : "[ ]";
        const label = isHi ? item.text_hi || item.text : item.text_en || item.text;
        out.push(`  ${mark} ${stripMarkdown(label)}`);
      });
    }
    const appText = d.plan.user_approved
      ? `${L.approved} (${formatReadableDate(d.plan.approved_at, lang)})`
      : L.notApproved;
    out.push(`${L.approval}: ${appText}`, "");
  }

  // 3. Calculator Snapshots
  out.push(L.sec3, sub);
  if (!d.snapshots.length) {
    out.push(L.emptySection, "");
  } else {
    d.snapshots.forEach((s, idx) => {
      const beUnits = s.breakeven_units !== null && s.breakeven_units !== undefined ? s.breakeven_units : L.notReachable;
      const beRev = s.breakeven_revenue !== null && s.breakeven_revenue !== undefined ? formatInr(s.breakeven_revenue) : L.notReachable;
      out.push(
        `#${idx + 1} (${formatReadableDate(s.created_at, lang)})`
      );
      out.push(
        `  ${L.sellPrice}: ${formatInr(s.selling_price)} | ${L.varCost}: ${formatInr(s.variable_cost_per_unit)} | ${L.fixedCost}: ${formatInr(s.fixed_cost)}`
      );
      out.push(
        `  ${L.marginAmt}: ${formatInr(s.margin_amount)} (${s.margin_percent}%) | ${L.beUnits}: ${beUnits} | ${L.beRev}: ${beRev}`
      );
    });
    out.push("");
  }

  // 4. Customer Validation
  out.push(L.sec4, sub);
  if (!d.validations.length) {
    out.push(L.emptySection, "");
  } else {
    d.validations.forEach((v) => {
      const mark = v.is_completed ? "[✓]" : "[ ]";
      const q = isHi ? v.question_text_hi || v.question_text : v.question_text_en || v.question_text;
      out.push(`${mark} [${v.item_type}] ${stripMarkdown(q)}`);
      if (v.customer_response) {
        out.push(`    ${L.customerQuote}: ${stripMarkdown(v.customer_response)}`);
      }
    });
    out.push("");
  }

  // 5. Fund & Comply
  out.push(L.sec5, sub);
  out.push(L.schemeReminder);
  if (!d.schemes.length) {
    out.push(L.emptySection, "");
  } else {
    d.schemes.forEach((sp) => {
      const title = isHi
        ? sp.scheme_title_hi || sp.scheme_title_en || `Scheme #${sp.scheme_id}`
        : sp.scheme_title_en || sp.scheme_title_hi || `Scheme #${sp.scheme_id}`;
      const docsObj = sp.checklist_state || {};
      const quizObj = sp.quiz_answers || {};
      const docsDone = Object.values(docsObj).filter(Boolean).length;
      const quizDone = Object.values(quizObj).filter(Boolean).length;
      out.push(`- ${stripMarkdown(title)} (${sp.scheme_data_status || "snapshot"})`);
      out.push(`    ${L.docsChecked}: ${docsDone} | ${L.quizChecked}: ${quizDone}`);
      if (sp.scheme_source_url) out.push(`    Source: ${sp.scheme_source_url}`);
    });
    out.push("");
  }

  // 6. Daily Operations
  out.push(L.sec6, sub);
  out.push(`* ${L.ledgerTitle}`);
  out.push(`  ${L.totalIncome}: ${formatInr(d.totals.total_income)} | ${L.totalExpense}: ${formatInr(d.totals.total_expense)} | ${L.netBalance}: ${formatInr(d.totals.net_balance)}`);
  if (!d.ledger.length) {
    out.push(`  ${L.emptySection}`);
  } else {
    d.ledger.forEach((e) => {
      const sign = e.entry_type === "income" ? "+" : "-";
      out.push(`  - ${e.entry_date} | ${stripMarkdown(e.title)} | ${sign}${formatInr(e.amount_inr)}`);
    });
  }
  out.push("");
  out.push(`* ${L.inventoryTitle}`);
  if (!d.inventory.length) {
    out.push(`  ${L.emptySection}`);
  } else {
    d.inventory.forEach((i) => {
      const flag = i.low_stock ? L.lowStock : L.okStock;
      out.push(`  - ${stripMarkdown(i.item_name)}: ${i.quantity} ${stripMarkdown(i.unit)} (${flag})`);
    });
  }
  out.push("");
  out.push(`* ${L.tasksTitle}`);
  if (!d.tasks.length) {
    out.push(`  ${L.emptySection}`);
  } else {
    d.tasks.forEach((tk) => {
      out.push(`  ${tk.is_done ? "[✓]" : "[ ]"} ${tk.due_date} - ${stripMarkdown(tk.title)}`);
    });
  }
  out.push("");

  // 7. Recent Chat Highlights
  out.push(L.sec7, sub);
  if (!d.messages.length) {
    out.push(L.emptySection, "");
  } else {
    d.messages.forEach((m) => {
      const who = m.role === "user" ? L.you : L.saathi;
      const note = m.redacted_sensitive_flag ? ` ${L.redactedNote}` : "";
      out.push(`[${who}]${note}: ${stripMarkdown(m.content_text)}`);
      out.push("");
    });
  }

  out.push(line);
  out.push(L.disclaimer);
  out.push(line);

  // Prefix UTF-8 BOM so Windows Notepad & Android readers render Hindi + ₹ cleanly
  return "\uFEFF" + out.join("\r\n");
}

export function downloadTxtReport(rawData, lang = "en") {
  const stamp = formatDateStamp(rawData?.exported_at);
  const content = buildTxtReport(rawData, lang);
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  triggerBlobDownload(blob, `UdyamSaathi-Report-${stamp}.txt`);
}

export function buildReportHtml(rawData, lang = "en") {
  const L = getLabels(lang);
  const d = normalizeReportData(rawData);
  const isHi = lang === "hi";
  const fontFamily = "'Noto Sans Devanagari', 'Nirmala UI', 'Kohinoor Devanagari', 'Mangal', 'Segoe UI', system-ui, sans-serif";

  const cardStyle = "background:#FFFFFF;border:1px solid #FDE68A;border-radius:12px;padding:14px 16px;margin-bottom:12px;break-inside:avoid;page-break-inside:avoid;";
  const headingStyle = "margin:0 0 10px 0;font-size:13.5px;font-weight:700;color:#1F1A14;border-bottom:2px solid #EAB308;padding-bottom:4px;";
  const thStyle = "background:#FEF9C3;color:#1C1917;font-size:11px;font-weight:700;text-align:left;padding:6px 8px;border:1px solid #FDE68A;";
  const tdStyle = "font-size:11px;color:#1C1917;padding:6px 8px;border:1px solid #FDE68A;vertical-align:top;break-inside:avoid;";
  const emptyHtml = `<p style="margin:0;font-size:11.5px;color:#57534E;font-style:italic;">${escapeHtml(L.emptySection)}</p>`;

  const checklistItems = d.plan && Array.isArray(d.plan.action_checklist) ? d.plan.action_checklist : [];
  const planHtml = !d.plan || (!d.plan.summary_text && !d.plan.pitch_text && !d.plan.budget_notes && !checklistItems.length)
    ? emptyHtml
    : `
      <div style="margin-bottom:8px;"><div style="font-size:11px;font-weight:700;color:#B45309;">${escapeHtml(L.summary)}</div><p style="margin:2px 0 0;font-size:11.5px;line-height:1.5;white-space:pre-wrap;">${escapeHtml(stripMarkdown(d.plan.summary_text) || L.notSet)}</p></div>
      <div style="margin-bottom:8px;"><div style="font-size:11px;font-weight:700;color:#B45309;">${escapeHtml(L.pitch)}</div><p style="margin:2px 0 0;font-size:11.5px;line-height:1.5;white-space:pre-wrap;">${escapeHtml(stripMarkdown(d.plan.pitch_text) || L.notSet)}</p></div>
      <div style="margin-bottom:8px;"><div style="font-size:11px;font-weight:700;color:#B45309;">${escapeHtml(L.budgetNotes)}</div><p style="margin:2px 0 0;font-size:11.5px;line-height:1.5;white-space:pre-wrap;">${escapeHtml(stripMarkdown(d.plan.budget_notes) || L.notSet)}</p></div>
      <div style="margin-bottom:6px;"><div style="font-size:11px;font-weight:700;color:#B45309;margin-bottom:3px;">${escapeHtml(L.checklist)}</div>
        ${checklistItems.length ? checklistItems.map((it) => {
          const label = isHi ? it.text_hi || it.text : it.text_en || it.text;
          return `<div style="font-size:11.5px;margin:2px 0;">${it.done ? "☑" : "☐"} ${escapeHtml(stripMarkdown(label))}</div>`;
        }).join("") : emptyHtml}
      </div>
      <div style="display:inline-block;margin-top:6px;background:${d.plan.user_approved ? "#EAB308" : "#FEF9C3"};color:#1C1917;font-size:10.5px;font-weight:700;padding:3px 10px;border-radius:999px;">
        ${escapeHtml(d.plan.user_approved ? `${L.approved} (${formatReadableDate(d.plan.approved_at, lang)})` : L.notApproved)}
      </div>`;

  const calcHtml = !d.snapshots.length
    ? emptyHtml
    : `<table style="width:100%;border-collapse:collapse;">
        <thead><tr>
          <th style="${thStyle}">${escapeHtml(L.sellPrice)}</th>
          <th style="${thStyle}">${escapeHtml(L.varCost)}</th>
          <th style="${thStyle}">${escapeHtml(L.fixedCost)}</th>
          <th style="${thStyle}">${escapeHtml(L.marginPct)}</th>
          <th style="${thStyle}">${escapeHtml(L.beUnits)}</th>
        </tr></thead>
        <tbody>
          ${d.snapshots.map((s) => `
            <tr style="break-inside:avoid;">
              <td style="${tdStyle}">${escapeHtml(formatInr(s.selling_price))}</td>
              <td style="${tdStyle}">${escapeHtml(formatInr(s.variable_cost_per_unit))}</td>
              <td style="${tdStyle}">${escapeHtml(formatInr(s.fixed_cost))}</td>
              <td style="${tdStyle}">${escapeHtml(formatInr(s.margin_amount))} (${escapeHtml(s.margin_percent)}%)</td>
              <td style="${tdStyle}">${escapeHtml(s.breakeven_units !== null && s.breakeven_units !== undefined ? `${s.breakeven_units} (${formatInr(s.breakeven_revenue)})` : L.notReachable)}</td>
            </tr>`).join("")}
        </tbody>
      </table>`;

  const valHtml = !d.validations.length
    ? emptyHtml
    : d.validations.map((v) => {
        const q = isHi ? v.question_text_hi || v.question_text : v.question_text_en || v.question_text;
        return `<div style="border-bottom:1px solid #FDE68A;padding:6px 0;break-inside:avoid;">
          <div style="font-size:11.5px;font-weight:600;color:#1C1917;">${v.is_completed ? "☑" : "☐"} ${escapeHtml(stripMarkdown(q))}</div>
          ${v.customer_response ? `<div style="font-size:11px;color:#57534E;margin:2px 0 0 18px;">${escapeHtml(L.customerQuote)}: ${escapeHtml(stripMarkdown(v.customer_response))}</div>` : ""}
        </div>`;
      }).join("");

  const schemeHtml = `
    <p style="margin:0 0 8px;background:#FEF9C3;border:1px solid #FDE68A;border-radius:8px;padding:6px 10px;font-size:10.5px;color:#1C1917;">${escapeHtml(L.schemeReminder)}</p>
    ${!d.schemes.length ? emptyHtml : d.schemes.map((sp) => {
      const title = isHi ? sp.scheme_title_hi || sp.scheme_title_en || `Scheme #${sp.scheme_id}` : sp.scheme_title_en || sp.scheme_title_hi || `Scheme #${sp.scheme_id}`;
      const docsDone = Object.values(sp.checklist_state || {}).filter(Boolean).length;
      const quizDone = Object.values(sp.quiz_answers || {}).filter(Boolean).length;
      return `<div style="padding:5px 0;border-bottom:1px solid #FDE68A;font-size:11.5px;break-inside:avoid;">
        <strong>${escapeHtml(stripMarkdown(title))}</strong>
        <span style="display:inline-block;background:#FEF9C3;border:1px solid #FDE68A;border-radius:999px;font-size:9.5px;font-weight:700;padding:1px 7px;margin-left:6px;text-transform:uppercase;">${escapeHtml(sp.scheme_data_status || "snapshot")}</span>
        <div style="font-size:10.5px;color:#57534E;margin-top:2px;">${escapeHtml(L.docsChecked)}: ${docsDone} | ${escapeHtml(L.quizChecked)}: ${quizDone}</div>
      </div>`;
    }).join("")}`;

  const ledgerRows = d.ledger.length
    ? `<table style="width:100%;border-collapse:collapse;margin-top:8px;">
        <thead><tr>
          <th style="${thStyle}">${escapeHtml(L.date)}</th>
          <th style="${thStyle}">${escapeHtml(L.item)}</th>
          <th style="${thStyle}">${escapeHtml(L.amount)}</th>
        </tr></thead>
        <tbody>${d.ledger.map((e) => `
          <tr style="break-inside:avoid;">
            <td style="${tdStyle}">${escapeHtml(e.entry_date)}</td>
            <td style="${tdStyle}">${escapeHtml(stripMarkdown(e.title))}</td>
            <td style="${tdStyle};font-weight:700;color:${e.entry_type === "income" ? "#B45309" : "#DC2626"};">${e.entry_type === "income" ? "+" : "-"}${escapeHtml(formatInr(e.amount_inr))}</td>
          </tr>`).join("")}
        </tbody></table>`
    : emptyHtml;

  const invHtml = d.inventory.length
    ? `<table style="width:100%;border-collapse:collapse;margin-top:6px;">
        <thead><tr>
          <th style="${thStyle}">${escapeHtml(L.item)}</th>
          <th style="${thStyle}">${escapeHtml(L.qty)}</th>
          <th style="${thStyle}">${escapeHtml(L.status)}</th>
        </tr></thead>
        <tbody>${d.inventory.map((i) => `
          <tr style="break-inside:avoid;">
            <td style="${tdStyle}">${escapeHtml(stripMarkdown(i.item_name))}</td>
            <td style="${tdStyle}">${escapeHtml(`${i.quantity} ${stripMarkdown(i.unit)}`)}</td>
            <td style="${tdStyle};font-weight:700;color:${i.low_stock ? "#DC2626" : "#1C1917"};">${escapeHtml(i.low_stock ? L.lowStock : L.okStock)}</td>
          </tr>`).join("")}
        </tbody></table>`
    : emptyHtml;

  const tasksHtml = d.tasks.length
    ? d.tasks.map((tk) => `<div style="font-size:11.5px;margin:2px 0;">${tk.is_done ? "☑" : "☐"} ${escapeHtml(tk.due_date)} — ${escapeHtml(stripMarkdown(tk.title))}</div>`).join("")
    : emptyHtml;

  const chatHtml = !d.messages.length
    ? emptyHtml
    : d.messages.map((m) => `
        <div style="background:${m.role === "user" ? "#FEF9C3" : "#FFFDF5"};border:1px solid #FDE68A;border-radius:8px;padding:7px 10px;margin-bottom:6px;font-size:11px;line-height:1.45;break-inside:avoid;">
          <strong style="color:#B45309;">${escapeHtml(m.role === "user" ? L.you : L.saathi)}${m.redacted_sensitive_flag ? ` ${escapeHtml(L.redactedNote)}` : ""}:</strong>
          <div style="margin-top:2px;white-space:pre-wrap;">${escapeHtml(stripMarkdown(m.content_text))}</div>
        </div>`).join("");

  return `
    <div style="width:740px;background:#FFFDF5;color:#1C1917;font-family:${fontFamily};padding:20px;box-sizing:border-box;">
      <div style="background:#1F1A14;color:#FEFCE8;border-radius:14px;padding:18px 20px;margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <div>
          <div style="font-size:20px;font-weight:700;color:#FEFCE8;">${escapeHtml(L.appTitle)}</div>
          <div style="font-size:11.5px;color:#FDE68A;margin-top:3px;">${escapeHtml(L.tagline)}</div>
        </div>
        <div style="text-align:right;font-size:11px;color:#FEFCE8;">
          <span style="display:inline-block;background:#EAB308;color:#1C1917;font-weight:700;padding:3px 10px;border-radius:999px;font-size:10.5px;">${escapeHtml(L.exportedOn)}: ${escapeHtml(formatDateStamp(d.exportedAt))}</span>
        </div>
      </div>

      <div style="${cardStyle}">
        <h2 style="${headingStyle}">${escapeHtml(L.sec1)}</h2>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px 16px;font-size:11.5px;">
          <div><strong>${escapeHtml(L.name)}:</strong> ${escapeHtml(stripMarkdown(d.user.display_name) || L.notSet)}</div>
          <div><strong>${escapeHtml(L.accountType)}:</strong> ${escapeHtml(d.user.is_guest ? L.guest : L.registered)}</div>
          ${!d.user.is_guest ? `
            <div><strong>${escapeHtml(L.email)}:</strong> ${escapeHtml(d.user.username_or_email || L.notSet)}</div>
            <div><strong>${escapeHtml(L.emailStatus)}:</strong> <span style="background:${d.user.email_verified ? "#EAB308" : "#FEF9C3"};color:#1C1917;font-weight:700;padding:1px 7px;border-radius:999px;font-size:10px;">${escapeHtml(d.user.email_verified ? L.verified : L.unverified)}</span></div>
          ` : ""}
          <div><strong>${escapeHtml(L.businessName)}:</strong> ${escapeHtml(stripMarkdown(d.profile.business_name) || L.notSet)}</div>
          <div><strong>${escapeHtml(L.location)}:</strong> ${escapeHtml(stripMarkdown(d.profile.state_city) || L.notSet)}</div>
          <div><strong>${escapeHtml(L.budget)}:</strong> ${escapeHtml(formatInr(d.profile.budget_inr || 0))}</div>
          <div><strong>${escapeHtml(L.stage)}:</strong> ${escapeHtml(d.profile.stage || L.notSet)}</div>
          <div style="grid-column:1/-1;"><strong>${escapeHtml(L.skills)}:</strong> ${escapeHtml(stripMarkdown(d.profile.skills_summary) || L.notSet)}</div>
          <div style="grid-column:1/-1;"><strong>${escapeHtml(L.customers)}:</strong> ${escapeHtml(stripMarkdown(d.profile.target_customers) || L.notSet)}</div>
        </div>
      </div>

      <div style="${cardStyle}">
        <h2 style="${headingStyle}">${escapeHtml(L.sec2)}</h2>
        ${planHtml}
      </div>

      <div style="${cardStyle}">
        <h2 style="${headingStyle}">${escapeHtml(L.sec3)}</h2>
        ${calcHtml}
      </div>

      <div style="${cardStyle}">
        <h2 style="${headingStyle}">${escapeHtml(L.sec4)}</h2>
        ${valHtml}
      </div>

      <div style="${cardStyle}">
        <h2 style="${headingStyle}">${escapeHtml(L.sec5)}</h2>
        ${schemeHtml}
      </div>

      <div style="${cardStyle}">
        <h2 style="${headingStyle}">${escapeHtml(L.sec6)}</h2>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:8px;text-align:center;">
          <div style="background:#FEF9C3;border:1px solid #FDE68A;border-radius:8px;padding:6px;">
            <div style="font-size:10px;color:#B45309;font-weight:700;">${escapeHtml(L.totalIncome)}</div>
            <div style="font-size:12.5px;font-weight:700;color:#1C1917;">${escapeHtml(formatInr(d.totals.total_income))}</div>
          </div>
          <div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:8px;padding:6px;">
            <div style="font-size:10px;color:#DC2626;font-weight:700;">${escapeHtml(L.totalExpense)}</div>
            <div style="font-size:12.5px;font-weight:700;color:#991B1B;">${escapeHtml(formatInr(d.totals.total_expense))}</div>
          </div>
          <div style="background:#1F1A14;border-radius:8px;padding:6px;">
            <div style="font-size:10px;color:#FDE68A;font-weight:700;">${escapeHtml(L.netBalance)}</div>
            <div style="font-size:12.5px;font-weight:700;color:#FACC15;">${escapeHtml(formatInr(d.totals.net_balance))}</div>
          </div>
        </div>
        <div style="font-size:11px;font-weight:700;color:#B45309;margin-top:6px;">${escapeHtml(L.ledgerTitle)}</div>
        ${ledgerRows}
        <div style="font-size:11px;font-weight:700;color:#B45309;margin-top:10px;">${escapeHtml(L.inventoryTitle)}</div>
        ${invHtml}
        <div style="font-size:11px;font-weight:700;color:#B45309;margin:10px 0 4px;">${escapeHtml(L.tasksTitle)}</div>
        ${tasksHtml}
      </div>

      <div style="${cardStyle}">
        <h2 style="${headingStyle}">${escapeHtml(L.sec7)}</h2>
        ${chatHtml}
      </div>

      <div style="background:#FEF9C3;border:1px solid #FDE68A;border-radius:10px;padding:10px 14px;font-size:10.5px;color:#1C1917;text-align:center;line-height:1.45;break-inside:avoid;">
        ${escapeHtml(L.disclaimer)}
      </div>
    </div>`;
}

export async function downloadPdfReport(rawData, lang = "en") {
  const [{ default: html2canvas }, { jsPDF }] = await Promise.all([
    import("html2canvas"),
    import("jspdf"),
  ]);

  const stamp = formatDateStamp(rawData?.exported_at);
  const container = document.createElement("div");
  container.style.position = "fixed";
  container.style.left = "-10000px";
  container.style.top = "0";
  container.style.width = "740px";
  container.style.background = "#FFFDF5";
  container.style.zIndex = "-1";
  container.innerHTML = buildReportHtml(rawData, lang);
  document.body.appendChild(container);

  try {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const target = container.firstElementChild || container;
    const canvas = await html2canvas(target, {
      scale: 2,
      useCORS: true,
      backgroundColor: "#FFFDF5",
      logging: false,
      windowWidth: 740,
    });

    const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 8;
    const usableWidth = pageWidth - margin * 2;
    const usableHeight = pageHeight - margin * 2;

    const pxPerMm = canvas.width / usableWidth;
    const sliceHeightPx = Math.floor(usableHeight * pxPerMm);

    let yOffset = 0;
    let pageIndex = 0;

    while (yOffset < canvas.height) {
      const currentSliceHeight = Math.min(sliceHeightPx, canvas.height - yOffset);
      const sliceCanvas = document.createElement("canvas");
      sliceCanvas.width = canvas.width;
      sliceCanvas.height = currentSliceHeight;
      const ctx = sliceCanvas.getContext("2d");
      ctx.fillStyle = "#FFFDF5";
      ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);
      ctx.drawImage(
        canvas,
        0,
        yOffset,
        canvas.width,
        currentSliceHeight,
        0,
        0,
        canvas.width,
        currentSliceHeight
      );

      const imgData = sliceCanvas.toDataURL("image/jpeg", 0.94);
      const renderHeightMm = currentSliceHeight / pxPerMm;
      if (pageIndex > 0) pdf.addPage();
      pdf.addImage(imgData, "JPEG", margin, margin, usableWidth, renderHeightMm);

      yOffset += currentSliceHeight;
      pageIndex += 1;
    }

    pdf.save(`UdyamSaathi-Report-${stamp}.pdf`);
  } finally {
    container.remove();
  }
}

export function openPrintReport(rawData, lang = "en") {
  const L = getLabels(lang);
  const reportHtml = buildReportHtml(rawData, lang);
  const win = window.open("", "_blank", "width=820,height=900");
  if (!win) {
    throw new Error(
      lang === "hi"
        ? "पॉप-अप ब्लॉक है। कृपया प्रिंट करने के लिए पॉप-अप की अनुमति दें या PDF डाउनलोड करें।"
        : "Pop-up blocked. Please allow pop-ups to print, or use the PDF download button."
    );
  }
  win.document.open();
  win.document.write(`<!doctype html>
    <html lang="${lang === "hi" ? "hi" : "en"}">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(L.appTitle)}</title>
        <style>
          body { margin: 0; padding: 12px; background: #FFFDF5; display: flex; justify-content: center; }
          @media print {
            body { padding: 0; background: #FFFDF5; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            @page { size: A4 portrait; margin: 8mm; }
          }
        </style>
      </head>
      <body>${reportHtml}</body>
    </html>`);
  win.document.close();
  win.focus();
  setTimeout(() => {
    try {
      win.print();
    } catch {
      // User can trigger print manually
    }
  }, 350);
}
