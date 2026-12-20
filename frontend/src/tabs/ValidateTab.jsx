import { BadgeAlert, CheckSquare, Lightbulb, Plus, Sparkles, Square, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import ReadAloudButton from "../components/ReadAloudButton";

export default function ValidateTab({ lang, t }) {
  const [items, setItems] = useState([]);
  const [confidence, setConfidence] = useState({
    total_checks: 0,
    completed_checks: 0,
    confidence_percent: 0,
    band: "early",
  });
  const [suggestion, setSuggestion] = useState("");
  const [loadingSuggest, setLoadingSuggest] = useState(false);
  const [newQuestion, setNewQuestion] = useState("");
  const [newType, setNewType] = useState("assumption");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/api/validate/items")
      .then((data) => {
        if (!active) return;
        setItems(data.items || []);
        if (data.confidence) setConfidence(data.confidence);
      })
      .catch((err) => {
        if (active) setErrorMsg(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleItem = async (item) => {
    try {
      const res = await apiRequest(`/api/validate/items/${item.id}`, {
        method: "PATCH",
        body: { is_completed: !item.is_completed },
      });
      setItems((prev) => prev.map((x) => (x.id === item.id ? res.item : x)));
      setConfidence(res.confidence);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleSaveResponse = async (item, responseText) => {
    try {
      const res = await apiRequest(`/api/validate/items/${item.id}`, {
        method: "PATCH",
        body: { customer_response: responseText },
      });
      setItems((prev) => prev.map((x) => (x.id === item.id ? res.item : x)));
      setConfidence(res.confidence);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAddCustom = async (e) => {
    e.preventDefault();
    if (!newQuestion.trim()) return;
    try {
      const res = await apiRequest("/api/validate/items", {
        method: "POST",
        body: {
          question_text: newQuestion.trim(),
          item_type: newType,
        },
      });
      setItems((prev) => [...prev, res.item]);
      setConfidence(res.confidence);
      setNewQuestion("");
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleDelete = async (itemId) => {
    try {
      const res = await apiRequest(`/api/validate/items/${itemId}`, { method: "DELETE" });
      setItems((prev) => prev.filter((x) => x.id !== itemId));
      setConfidence(res.confidence);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleSuggestTests = async () => {
    setLoadingSuggest(true);
    setErrorMsg("");
    try {
      const res = await apiRequest("/api/validate/suggest", {
        method: "POST",
        body: { language: lang },
      });
      setSuggestion(res.text);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setLoadingSuggest(false);
    }
  };

  const getDisplayQuestion = (item) =>
    lang === "hi"
      ? item.question_text_hi || item.question_text
      : item.question_text_en || item.question_text;

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 phone-scrollbar">
      {/* Compact 1-2 line "How Validate Works" helper strip */}
      <div className="flex items-start gap-2 rounded-2xl bg-primary-soft border border-primary-border px-3 py-2.5 text-espresso">
        <Lightbulb className="w-4 h-4 shrink-0 mt-0.5 text-accent-dark" />
        <p className="text-[11.5px] leading-snug">
          <span className="font-bold">{t.validate.howItWorksTitle}: </span>
          <span>{t.validate.howItWorks}</span>
        </p>
      </div>

      {/* Assumptions vs Verified Facts Badge */}
      <div className="rounded-2xl bg-saffron-50 border border-saffron-500/30 p-3.5 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-saffron-600 font-bold text-xs">
            <BadgeAlert className="w-4 h-4 shrink-0" />
            <span>{t.validate.badgeTitle}</span>
          </div>
          <ReadAloudButton
            text={t.validate.badgeDesc}
            lang={lang}
            label={t.readAloud}
            stopLabel={t.stopListening}
            startingLabel={t.startingSpeech}
          />
        </div>
        <p className="text-xs text-slate-700 leading-relaxed">{t.validate.badgeDesc}</p>
      </div>

      {/* Dynamic Confidence Meter */}
      <div className="rounded-2xl bg-white border border-surface-border p-3.5 shadow-sm space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-slate-900">{t.validate.confidenceTitle}</h2>
          <span className="text-sm font-extrabold text-brand-700">{confidence.confidence_percent}%</span>
        </div>
        <div className="h-3 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full bg-primary transition-all duration-300"
            style={{ width: `${confidence.confidence_percent}%` }}
          />
        </div>
        <p className="text-[11px] text-slate-600">
          {confidence.completed_checks} / {confidence.total_checks} {t.validate.checksCompleted}
        </p>
      </div>

      {/* Low-Cost Market Test Suggestions */}
      <div className="rounded-2xl bg-white border border-surface-border p-3.5 shadow-sm space-y-2.5">
        <button
          type="button"
          onClick={handleSuggestTests}
          disabled={loadingSuggest}
          className="w-full tap-target flex items-center justify-center gap-2 rounded-xl bg-brand-50 border border-brand-200 text-brand-800 text-xs font-semibold py-2.5 px-3 hover:bg-brand-100"
        >
          <Sparkles className="w-4 h-4" />
          <span>{loadingSuggest ? t.saving : t.validate.aiTestsBtn}</span>
        </button>

        {suggestion && (
          <div className="rounded-xl bg-surface-bg border border-surface-border p-3 text-xs text-slate-800 whitespace-pre-wrap space-y-2">
            <p>{suggestion}</p>
            <ReadAloudButton
              text={suggestion}
              lang={lang}
              label={t.readAloud}
              stopLabel={t.stopListening}
              startingLabel={t.startingSpeech}
            />
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* 5-Question Interview & Risk Checklist */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-bold text-slate-800">{t.validate.interviewTitle}</h3>
        {items.length === 0 && (
          <p className="rounded-2xl bg-white border border-surface-border p-3 text-xs text-surface-muted">
            {t.validate.emptyState}
          </p>
        )}
        {items.map((item) => {
          const questionText = getDisplayQuestion(item);
          return (
            <div
              key={item.id}
              className="rounded-2xl bg-white border border-surface-border p-3 shadow-sm space-y-2"
            >
              <div className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => handleToggleItem(item)}
                  className="tap-target flex items-center justify-center shrink-0 text-brand-700"
                  aria-label={t.toggleCheckAria}
                >
                  {item.is_completed ? (
                    <CheckSquare className="w-5 h-5" />
                  ) : (
                    <Square className="w-5 h-5 text-slate-400" />
                  )}
                </button>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="inline-block rounded-full bg-primary-soft border border-primary-border px-2 py-0.5 text-[10px] font-semibold text-espresso">
                      {t.validate.itemTypes[item.item_type] || item.item_type}
                    </span>
                    <ReadAloudButton
                      text={questionText}
                      lang={lang}
                      label={t.readAloud}
                      stopLabel={t.stopListening}
                      startingLabel={t.startingSpeech}
                      compact
                    />
                  </div>
                  <p
                    className={`text-xs font-medium leading-snug ${
                      item.is_completed ? "text-slate-500 line-through" : "text-slate-900"
                    }`}
                  >
                    {questionText}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="tap-target flex items-center justify-center text-slate-400 hover:text-red-600"
                  aria-label={t.delete}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>

              <input
                type="text"
                defaultValue={item.customer_response}
                onBlur={(e) => {
                  if (e.target.value !== item.customer_response) {
                    handleSaveResponse(item, e.target.value);
                  }
                }}
                placeholder={t.validate.responsePh}
                className="w-full tap-target rounded-xl border border-surface-border bg-surface-bg px-3 py-2 text-xs"
              />
            </div>
          );
        })}
      </div>

      {/* Add Custom Assumption / Risk */}
      <form
        onSubmit={handleAddCustom}
        className="rounded-2xl bg-white border border-surface-border p-3 shadow-sm space-y-2"
      >
        <input
          type="text"
          value={newQuestion}
          onChange={(e) => setNewQuestion(e.target.value)}
          placeholder={t.validate.addCustomPh}
          className="w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs"
        />
        <div className="flex items-center gap-2">
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value)}
            className="flex-1 tap-target rounded-xl border border-surface-border bg-white px-2.5 py-2 text-xs"
          >
            <option value="assumption">{t.validate.itemTypes.assumption}</option>
            <option value="risk">{t.validate.itemTypes.risk}</option>
            <option value="interview">{t.validate.itemTypes.interview}</option>
          </select>
          <button
            type="submit"
            className="tap-target inline-flex items-center gap-1 rounded-xl bg-primary text-primary-on text-xs font-bold px-4 py-2 hover:bg-primary-hover"
          >
            <Plus className="w-4 h-4" />
            <span>{t.add}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
