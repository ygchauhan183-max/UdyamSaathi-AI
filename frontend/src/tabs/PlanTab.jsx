import { Calculator, CheckCircle2, Info, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import ReadAloudButton from "../components/ReadAloudButton";
import { isTextScriptMismatched } from "../utils/tts";

export default function PlanTab({ lang, t }) {
  const [summaryText, setSummaryText] = useState("");
  const [pitchText, setPitchText] = useState("");
  const [budgetNotes, setBudgetNotes] = useState("");
  const [draftUnverified, setDraftUnverified] = useState(false);
  const [checklist, setChecklist] = useState([]);
  const [newStep, setNewStep] = useState("");
  const [userApproved, setUserApproved] = useState(false);
  const [approvedAt, setApprovedAt] = useState(null);
  const [planStatus, setPlanStatus] = useState("");

  // Deterministic Calculator State
  const [fixedCost, setFixedCost] = useState("5000");
  const [varCost, setVarCost] = useState("40");
  const [sellPrice, setSellPrice] = useState("80");
  const [calcResult, setCalcResult] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/api/plan")
      .then((data) => {
        if (!active) return;
        const p = data.plan;
        setSummaryText(p.summary_text || "");
        setPitchText(p.pitch_text || "");
        setBudgetNotes(p.budget_notes || "");
        setChecklist(p.action_checklist || []);
        setDraftUnverified(Boolean(p.summary_text));
        setUserApproved(Boolean(p.user_approved));
        setApprovedAt(p.approved_at);
        setSnapshots(data.snapshots || []);
        if (data.latest_snapshot) {
          setFixedCost(String(data.latest_snapshot.fixed_cost));
          setVarCost(String(data.latest_snapshot.variable_cost_per_unit));
          setSellPrice(String(data.latest_snapshot.selling_price));
          setCalcResult({
            ...data.latest_snapshot,
            breakeven_feasible: data.latest_snapshot.breakeven_units !== null,
          });
        }
      })
      .catch((err) => {
        if (active) setErrorMsg(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const persistPlan = async (overrides = {}) => {
    setPlanStatus(t.saving);
    setErrorMsg("");
    try {
      const res = await apiRequest("/api/plan", {
        method: "PUT",
        body: {
          summary_text: overrides.summary_text ?? summaryText,
          pitch_text: overrides.pitch_text ?? pitchText,
          budget_notes: overrides.budget_notes ?? budgetNotes,
          action_checklist: overrides.action_checklist ?? checklist,
          user_approved: overrides.user_approved ?? userApproved,
        },
      });
      setUserApproved(Boolean(res.plan.user_approved));
      setApprovedAt(res.plan.approved_at);
      setPlanStatus(t.saved);
      setTimeout(() => setPlanStatus(""), 2500);
    } catch (err) {
      setPlanStatus("");
      setErrorMsg(err.message);
    }
  };

  const handleAiDraft = async () => {
    setPlanStatus(t.saving);
    setErrorMsg("");
    try {
      const res = await apiRequest("/api/plan/draft", {
        method: "POST",
        body: { language: lang },
      });
      const d = res.draft;
      const newChecklist = (d.action_checklist || []).map((entry) =>
        typeof entry === "string" ? { text: entry, done: false } : { ...entry, done: Boolean(entry.done) }
      );
      setSummaryText(d.summary_text || "");
      setPitchText(d.pitch_text || "");
      if (d.budget_notes) setBudgetNotes(d.budget_notes);
      setDraftUnverified(Boolean(d.unverified_notice));
      setChecklist(newChecklist);
      setUserApproved(false);
      setApprovedAt(null);
      await persistPlan({
        summary_text: d.summary_text || "",
        pitch_text: d.pitch_text || "",
        budget_notes: d.budget_notes ?? budgetNotes,
        action_checklist: newChecklist,
        user_approved: false,
      });
    } catch (err) {
      setPlanStatus("");
      setErrorMsg(err.message);
    }
  };

  const handleCalculate = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    try {
      const res = await apiRequest("/api/plan/calculate", {
        method: "POST",
        body: {
          fixed_cost: Number(fixedCost),
          variable_cost_per_unit: Number(varCost),
          selling_price: Number(sellPrice),
          save_snapshot: true,
        },
      });
      setCalcResult(res.calculation);
      if (res.snapshot) {
        setSnapshots((prev) => [res.snapshot, ...prev].slice(0, 10));
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleToggleChecklist = (idx) => {
    const updated = checklist.map((item, i) => (i === idx ? { ...item, done: !item.done } : item));
    setChecklist(updated);
    persistPlan({ action_checklist: updated });
  };

  const handleAddChecklist = () => {
    if (!newStep.trim()) return;
    const updated = [...checklist, { text: newStep.trim(), done: false }];
    setChecklist(updated);
    setNewStep("");
    persistPlan({ action_checklist: updated });
  };

  const handleRemoveChecklist = (idx) => {
    const updated = checklist.filter((_, i) => i !== idx);
    setChecklist(updated);
    persistPlan({ action_checklist: updated });
  };

  const calcExplainText = calcResult
    ? lang === "hi"
      ? calcResult.note_hi || ""
      : calcResult.note_en || ""
    : "";

  const getChecklistLabel = (item) =>
    lang === "hi" ? item.text_hi || item.text : item.text_en || item.text;

  const summaryMismatch =
    isTextScriptMismatched(summaryText, lang) || isTextScriptMismatched(pitchText, lang);

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-4 phone-scrollbar">
      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Deterministic Calculator Card */}
      <form
        onSubmit={handleCalculate}
        className="rounded-2xl bg-white border border-brand-200 p-3.5 shadow-sm space-y-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 text-brand-800 font-bold text-xs">
              <Calculator className="w-4 h-4" />
              <span>{t.plan.calcTitle}</span>
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">{t.plan.calcSubtitle}</p>
          </div>
          {calcExplainText && (
            <ReadAloudButton
              text={calcExplainText}
              lang={lang}
              label={t.readAloud}
              stopLabel={t.stopListening}
              startingLabel={t.startingSpeech}
            />
          )}
        </div>

        <div className="grid grid-cols-1 gap-2">
          <label className="text-[11px] font-semibold text-slate-700">
            {t.plan.fixedCost}
            <input
              type="number"
              min="0"
              step="any"
              required
              value={fixedCost}
              onChange={(e) => setFixedCost(e.target.value)}
              className="mt-1 w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs font-normal"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="text-[11px] font-semibold text-slate-700">
              {t.plan.varCost}
              <input
                type="number"
                min="0"
                step="any"
                required
                value={varCost}
                onChange={(e) => setVarCost(e.target.value)}
                className="mt-1 w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs font-normal"
              />
            </label>
            <label className="text-[11px] font-semibold text-slate-700">
              {t.plan.sellPrice}
              <input
                type="number"
                min="0"
                step="any"
                required
                value={sellPrice}
                onChange={(e) => setSellPrice(e.target.value)}
                className="mt-1 w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs font-normal"
              />
            </label>
          </div>
        </div>

        <button
          type="submit"
          className="w-full tap-target rounded-xl bg-primary text-primary-on text-xs font-bold py-2.5 hover:bg-primary-hover"
        >
          {t.plan.calcBtn}
        </button>

        {calcResult && (
          <div className="rounded-xl bg-brand-50/70 border border-brand-100 p-3 space-y-2">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-white p-2 border border-brand-100">
                <p className="text-[10px] text-slate-500">{t.plan.unitCost}</p>
                <p className="text-xs font-bold text-slate-900">₹{calcResult.unit_cost}</p>
              </div>
              <div className="rounded-lg bg-white p-2 border border-brand-100">
                <p className="text-[10px] text-slate-500">{t.plan.marginAmt}</p>
                <p
                  className={`text-xs font-bold ${
                    calcResult.margin_amount > 0 ? "text-brand-700" : "text-red-600"
                  }`}
                >
                  ₹{calcResult.margin_amount}
                </p>
              </div>
              <div className="rounded-lg bg-white p-2 border border-brand-100">
                <p className="text-[10px] text-slate-500">{t.plan.marginPct}</p>
                <p className="text-xs font-bold text-slate-900">{calcResult.margin_percent}%</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="rounded-lg bg-white p-2 border border-brand-100">
                <p className="text-[10px] text-slate-500">{t.plan.breakevenUnits}</p>
                <p className="text-xs font-bold text-slate-900">
                  {calcResult.breakeven_units !== null ? calcResult.breakeven_units : t.plan.notReachable}
                </p>
              </div>
              <div className="rounded-lg bg-white p-2 border border-brand-100">
                <p className="text-[10px] text-slate-500">{t.plan.breakevenRev}</p>
                <p className="text-xs font-bold text-slate-900">
                  {calcResult.breakeven_revenue !== null
                    ? `₹${calcResult.breakeven_revenue}`
                    : t.plan.notReachable}
                </p>
              </div>
            </div>

            {calcExplainText && (
              <p className="text-[11px] text-slate-700 leading-relaxed">{calcExplainText}</p>
            )}
          </div>
        )}

        {snapshots.length > 0 && (
          <div className="pt-1">
            <p className="text-[10.5px] font-semibold text-slate-500 mb-1">
              {t.plan.recentSnapshots} ({snapshots.length})
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {snapshots.slice(0, 4).map((s) => (
                <div
                  key={s.id}
                  className="shrink-0 rounded-lg border border-surface-border bg-surface-bg px-2.5 py-1.5 text-[10.5px] text-slate-700"
                >
                  {t.plan.snapSellPrefix} ₹{s.selling_price} | {t.plan.snapMarginPrefix} {s.margin_percent}% |{" "}
                  {t.plan.snapBePrefix} {s.breakeven_units ?? t.plan.snapNa}
                </div>
              ))}
            </div>
          </div>
        )}
      </form>

      {/* Editable Business Plan & Pitch */}
      <div className="rounded-2xl bg-white border border-surface-border p-3.5 shadow-sm space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-slate-900">{t.plan.title}</h2>
          <button
            type="button"
            onClick={handleAiDraft}
            className="inline-flex items-center gap-1 rounded-xl bg-brand-50 border border-brand-200 px-3 py-1.5 text-[11px] font-semibold text-brand-800 hover:bg-brand-100"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t.plan.aiDraftBtn}</span>
          </button>
        </div>

        {summaryMismatch && (
          <div className="flex items-center justify-between gap-2 rounded-xl bg-primary-soft border border-primary-border px-3 py-2 text-[11px] text-espresso">
            <span className="font-medium">
              {lang === "hi"
                ? "यह ड्राफ्ट दूसरी भाषा में है।"
                : "This draft is in a different language."}
            </span>
            <button
              type="button"
              onClick={handleAiDraft}
              className="inline-flex items-center gap-1 rounded-lg bg-primary text-primary-on px-2.5 py-1 text-[11px] font-bold hover:bg-primary-hover shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{t.plan.regenerateInLang}</span>
            </button>
          </div>
        )}

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="plan-summary" className="text-[11px] font-semibold text-slate-700">
              {t.plan.summaryLabel}
            </label>
            <ReadAloudButton
              text={summaryText}
              lang={lang}
              label={t.readAloud}
              stopLabel={t.stopListening}
              startingLabel={t.startingSpeech}
              compact
            />
          </div>
          <textarea
            id="plan-summary"
            rows={3}
            value={summaryText}
            onChange={(e) => setSummaryText(e.target.value)}
            placeholder={t.plan.summaryPh}
            className="w-full rounded-xl border border-surface-border p-2.5 text-xs font-normal"
          />
          {draftUnverified && summaryText.trim() && (
            <div className="inline-flex items-center gap-1 rounded-full bg-primary-soft border border-primary-border px-2 py-0.5 text-[10px] font-semibold text-espresso">
              <Info className="w-3 h-3 text-accent-dark shrink-0" />
              <span>{t.plan.unverifiedBadge}</span>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="plan-pitch" className="text-[11px] font-semibold text-slate-700">
              {t.plan.pitchLabel}
            </label>
            <ReadAloudButton
              text={pitchText}
              lang={lang}
              label={t.readAloud}
              stopLabel={t.stopListening}
              startingLabel={t.startingSpeech}
              compact
            />
          </div>
          <textarea
            id="plan-pitch"
            rows={2}
            value={pitchText}
            onChange={(e) => setPitchText(e.target.value)}
            placeholder={t.plan.pitchPh}
            className="w-full rounded-xl border border-surface-border p-2.5 text-xs font-normal"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="plan-budget" className="text-[11px] font-semibold text-slate-700">
              {t.plan.budgetNotesLabel}
            </label>
            <ReadAloudButton
              text={budgetNotes}
              lang={lang}
              label={t.readAloud}
              stopLabel={t.stopListening}
              startingLabel={t.startingSpeech}
              compact
            />
          </div>
          <textarea
            id="plan-budget"
            rows={2}
            value={budgetNotes}
            onChange={(e) => setBudgetNotes(e.target.value)}
            placeholder={t.plan.budgetNotesPh}
            className="w-full rounded-xl border border-surface-border p-2.5 text-xs font-normal"
          />
        </div>

        {/* Action Checklist */}
        <div className="space-y-2">
          <span className="block text-[11px] font-semibold text-slate-700">{t.plan.checklistLabel}</span>
          {checklist.length === 0 && (
            <p className="text-[11px] text-surface-muted bg-surface-bg rounded-xl px-3 py-2">
              {t.plan.checklistEmpty}
            </p>
          )}
          {checklist.map((item, idx) => (
            <div key={item.item_key || idx} className="flex items-center gap-2 rounded-xl bg-surface-bg px-2.5 py-1.5">
              <input
                type="checkbox"
                checked={Boolean(item.done)}
                onChange={() => handleToggleChecklist(idx)}
                className="h-4 w-4 rounded text-brand-700"
              />
              <span className={`flex-1 text-xs ${item.done ? "line-through text-slate-400" : "text-slate-800"}`}>
                {getChecklistLabel(item)}
              </span>
              <button
                type="button"
                onClick={() => handleRemoveChecklist(idx)}
                className="text-slate-400 hover:text-red-600 p-1"
                aria-label={t.delete}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          <div className="flex gap-2">
            <input
              type="text"
              value={newStep}
              onChange={(e) => setNewStep(e.target.value)}
              placeholder={t.plan.addChecklistPh}
              className="flex-1 tap-target rounded-xl border border-surface-border px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={handleAddChecklist}
              className="tap-target rounded-xl bg-espresso text-espresso-cream px-3 text-xs font-bold inline-flex items-center gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>{t.add}</span>
            </button>
          </div>
        </div>

        {/* Explicit User Reviewed & Approved Toggle */}
        <div
          className={`rounded-xl border p-3 space-y-1 ${
            userApproved ? "bg-primary-soft border-primary" : "bg-surface-bg border-surface-border"
          }`}
        >
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={userApproved}
              onChange={(e) => {
                const next = e.target.checked;
                setUserApproved(next);
                persistPlan({ user_approved: next });
              }}
              className="mt-0.5 h-5 w-5 rounded"
            />
            <div className="flex-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-surface-ink">
                <CheckCircle2 className={`w-4 h-4 ${userApproved ? "text-accent-dark" : "text-slate-400"}`} />
                <span>{t.plan.approvalTitle}</span>
              </div>
              <p className="text-[11px] text-surface-muted mt-0.5">{t.plan.approvalDesc}</p>
              {userApproved && approvedAt && (
                <p className="text-[10.5px] font-bold text-accent-dark mt-1">
                  {t.plan.approvedAt}: {new Date(approvedAt).toLocaleString()}
                </p>
              )}
            </div>
          </label>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-accent-dark">{planStatus}</span>
          <button
            type="button"
            onClick={() => persistPlan()}
            className="tap-target rounded-xl bg-primary text-primary-on text-xs font-bold px-4 py-2 hover:bg-primary-hover"
          >
            {t.plan.savePlanBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
