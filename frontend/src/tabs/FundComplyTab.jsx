import { ChevronDown, ChevronUp, ExternalLink, Info, MapPin, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import ReadAloudButton from "../components/ReadAloudButton";
import SafetyBanner from "../components/SafetyBanner";

const STATUS_BADGE = {
  verified: "bg-primary-soft text-espresso border-primary",
  snapshot: "bg-amber-100 text-amber-900 border-amber-300",
  uncertain: "bg-stone-200 text-stone-700 border-stone-300",
};

export default function FundComplyTab({ lang, t }) {
  const [schemes, setSchemes] = useState([]);
  const [cscCenters, setCscCenters] = useState([]);
  const [progressMap, setProgressMap] = useState({});
  const [stateFilter, setStateFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [searchText, setSearchText] = useState("");
  const [expandedId, setExpandedId] = useState(null);

  const [aiHelperResult, setAiHelperResult] = useState({});
  const [questionInput, setQuestionInput] = useState({});
  const [statusNotice, setStatusNotice] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const fetchSchemes = async (s = stateFilter, c = categoryFilter, q = searchText) => {
    try {
      const params = new URLSearchParams();
      if (s !== "all") params.set("state", s);
      if (c !== "all") params.set("category", c);
      if (q.trim()) params.set("q", q.trim());
      const data = await apiRequest(`/api/schemes?${params.toString()}`);
      setSchemes(data.schemes || []);
      setCscCenters(data.csc_centers || []);
      setProgressMap(data.user_progress || {});
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  useEffect(() => {
    fetchSchemes();
  }, [stateFilter, categoryFilter]);

  const getSchemeProgress = (schemeId) => {
    return (
      progressMap[String(schemeId)] || {
        quiz_answers: { q1: false, q2: false, q3: false },
        checklist_state: {},
        draft_answers: {},
        user_approved: false,
      }
    );
  };

  const updateLocalProgress = (schemeId, updater) => {
    setProgressMap((prev) => {
      const cur = prev[String(schemeId)] || {
        quiz_answers: {},
        checklist_state: {},
        draft_answers: {},
        user_approved: false,
      };
      return { ...prev, [String(schemeId)]: updater(cur) };
    });
  };

  const saveProgress = async (schemeId) => {
    const p = getSchemeProgress(schemeId);
    setErrorMsg("");
    try {
      const res = await apiRequest(`/api/schemes/${schemeId}/progress`, {
        method: "PUT",
        body: {
          quiz_answers: p.quiz_answers,
          checklist_state: p.checklist_state,
          draft_answers: p.draft_answers,
          user_approved: Boolean(p.user_approved),
        },
      });
      setProgressMap((prev) => ({ ...prev, [String(schemeId)]: res.progress }));
      setStatusNotice(t.saved);
      setTimeout(() => setStatusNotice(""), 2000);
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const handleAiHelp = async (schemeId, mode) => {
    setErrorMsg("");
    try {
      const res = await apiRequest(`/api/schemes/${schemeId}/ai-help`, {
        method: "POST",
        body: {
          mode,
          language: lang,
          question: questionInput[schemeId] || "",
        },
      });
      setAiHelperResult((prev) => ({ ...prev, [schemeId]: res.text }));
      if (res.redaction_warning) {
        setStatusNotice(res.redaction_warning);
      }
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 phone-scrollbar">
      <SafetyBanner text={t.safetyBanner} />

      {/* Live API Unavailable / Snapshot Notice */}
      <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3 space-y-1.5 text-[11.5px] text-amber-950">
        <div className="flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <p>{t.schemes.apiNotice}</p>
        </div>
        <p className="font-semibold text-amber-900 pl-6">{t.schemes.nonGuarantee}</p>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white border border-surface-border p-3 shadow-sm space-y-2">
        <div className="flex gap-2">
          <input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") fetchSchemes(stateFilter, categoryFilter, searchText);
            }}
            placeholder={t.schemes.searchPh}
            className="flex-1 tap-target rounded-xl border border-surface-border px-3 py-2 text-xs"
          />
          <button
            type="button"
            onClick={() => fetchSchemes(stateFilter, categoryFilter, searchText)}
            className="tap-target rounded-xl bg-primary text-primary-on text-xs font-bold px-3.5 hover:bg-primary-hover"
          >
            {t.goBtn}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value)}
            className="tap-target rounded-xl border border-surface-border bg-white px-2.5 py-2 text-xs"
          >
            <option value="all">{t.schemes.allStates}</option>
            <option value="Uttar Pradesh">{t.schemes.states["Uttar Pradesh"]}</option>
            <option value="Bihar">{t.schemes.states.Bihar}</option>
            <option value="Rajasthan">{t.schemes.states.Rajasthan}</option>
            <option value="Madhya Pradesh">{t.schemes.states["Madhya Pradesh"]}</option>
            <option value="Maharashtra">{t.schemes.states.Maharashtra}</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="tap-target rounded-xl border border-surface-border bg-white px-2.5 py-2 text-xs"
          >
            <option value="all">{t.schemes.allCategories}</option>
            <option value="registration">{t.schemes.categories.registration}</option>
            <option value="micro_business_loan">{t.schemes.categories.micro_business_loan}</option>
            <option value="women_entrepreneur">{t.schemes.categories.women_entrepreneur}</option>
            <option value="manufacturing_service">{t.schemes.categories.manufacturing_service}</option>
            <option value="street_vendor">{t.schemes.categories.street_vendor}</option>
            <option value="food_compliance">{t.schemes.categories.food_compliance}</option>
          </select>
        </div>
      </div>

      {statusNotice && (
        <div className="rounded-xl bg-brand-50 border border-brand-200 px-3 py-2 text-xs text-brand-800">
          {statusNotice}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
          {errorMsg}
        </div>
      )}

      {/* Scheme Cards */}
      <div className="space-y-2.5">
        {schemes.length === 0 && (
          <p className="rounded-2xl bg-white border border-surface-border p-3 text-xs text-surface-muted">
            {t.schemes.emptySchemes}
          </p>
        )}
        {schemes.map((scheme) => {
          const isOpen = expandedId === scheme.id;
          const title = lang === "hi" ? scheme.title_hi : scheme.title_en;
          const summary = lang === "hi" ? scheme.eligibility_summary_hi : scheme.eligibility_summary_en;
          const progress = getSchemeProgress(scheme.id);

          return (
            <div
              key={scheme.id}
              className="rounded-2xl bg-white border border-surface-border shadow-sm overflow-hidden"
            >
              <button
                type="button"
                onClick={() => setExpandedId(isOpen ? null : scheme.id)}
                className="w-full tap-target p-3.5 text-left flex items-start justify-between gap-2"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                        STATUS_BADGE[scheme.data_status] || STATUS_BADGE.snapshot
                      }`}
                    >
                      {t.schemes.dataStatuses[scheme.data_status] || scheme.data_status}
                    </span>
                    <span className="text-[10.5px] text-slate-500">
                      {t.schemes.lastVerified}: {scheme.last_verified_date}
                    </span>
                  </div>
                  <h3 className="text-xs font-bold text-slate-900 leading-snug">{title}</h3>
                  <p className="text-[11px] text-slate-600">{scheme.state_scope}</p>
                </div>
                {isOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0 mt-1" />
                )}
              </button>

              {isOpen && (
                <div className="border-t border-surface-border p-3.5 space-y-3 bg-surface-bg/50">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs text-slate-700 leading-relaxed">{summary}</p>
                    <ReadAloudButton
                      text={summary}
                      lang={lang}
                      label={t.readAloud}
                      stopLabel={t.stopListening}
                      startingLabel={t.startingSpeech}
                    />
                  </div>

                  {/* Official Source Link */}
                  <div className="flex items-center justify-between text-[11px] bg-white rounded-xl border border-surface-border px-3 py-2">
                    <span className="text-slate-600 truncate pr-2">{scheme.source_name}</span>
                    <a
                      href={scheme.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-brand-700 shrink-0"
                    >
                      <span>{t.schemes.officialLink}</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>

                  {/* Self-Check Quiz */}
                  <div className="rounded-xl bg-white border border-surface-border p-3 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-800">{t.schemes.quizTitle}</p>
                    {[
                      ["q1", t.schemes.quizQ1],
                      ["q2", t.schemes.quizQ2],
                      ["q3", t.schemes.quizQ3],
                    ].map(([key, label]) => (
                      <label key={key} className="flex items-center gap-2 text-xs text-slate-700 py-0.5">
                        <input
                          type="checkbox"
                          checked={Boolean(progress.quiz_answers?.[key])}
                          onChange={(e) =>
                            updateLocalProgress(scheme.id, (cur) => ({
                              ...cur,
                              quiz_answers: { ...cur.quiz_answers, [key]: e.target.checked },
                            }))
                          }
                          className="h-4 w-4 rounded text-brand-700"
                        />
                        <span>{label}</span>
                      </label>
                    ))}
                  </div>

                  {/* Required Docs Checklist */}
                  <div className="rounded-xl bg-white border border-surface-border p-3 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-800">{t.schemes.docsTitle}</p>
                    {(scheme.required_docs || []).map((doc, i) => (
                      <label key={i} className="flex items-start gap-2 text-xs text-slate-700 py-0.5">
                        <input
                          type="checkbox"
                          checked={Boolean(progress.checklist_state?.[String(i)])}
                          onChange={(e) =>
                            updateLocalProgress(scheme.id, (cur) => ({
                              ...cur,
                              checklist_state: {
                                ...cur.checklist_state,
                                [String(i)]: e.target.checked,
                              },
                            }))
                          }
                          className="mt-0.5 h-4 w-4 rounded text-brand-700"
                        />
                        <span>{doc}</span>
                      </label>
                    ))}
                  </div>

                  {/* Form Explainer & Draft Answer Generator */}
                  <div className="rounded-xl bg-white border border-surface-border p-3 space-y-2">
                    <input
                      type="text"
                      value={questionInput[scheme.id] || ""}
                      onChange={(e) =>
                        setQuestionInput((prev) => ({ ...prev, [scheme.id]: e.target.value }))
                      }
                      placeholder={t.schemes.draftQuestionPh}
                      className="w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleAiHelp(scheme.id, "explain")}
                        className="tap-target inline-flex items-center justify-center gap-1 rounded-xl bg-brand-50 border border-brand-200 text-brand-800 text-xs font-semibold py-2"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{t.schemes.explainBtn}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAiHelp(scheme.id, "draft_answer")}
                        className="tap-target inline-flex items-center justify-center gap-1 rounded-xl bg-espresso text-espresso-cream text-xs font-bold py-2"
                      >
                        <span>{t.schemes.draftBtn}</span>
                      </button>
                    </div>

                    {aiHelperResult[scheme.id] && (
                      <div className="rounded-xl bg-brand-50/60 border border-brand-100 p-2.5 text-xs text-slate-800 whitespace-pre-wrap space-y-2">
                        <p>{aiHelperResult[scheme.id]}</p>
                        <ReadAloudButton
                          text={aiHelperResult[scheme.id]}
                          lang={lang}
                          label={t.readAloud}
                          stopLabel={t.stopListening}
                          startingLabel={t.startingSpeech}
                        />
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => saveProgress(scheme.id)}
                    className="w-full tap-target rounded-xl bg-primary text-primary-on text-xs font-bold py-2.5 hover:bg-primary-hover"
                  >
                    {t.schemes.saveProgress}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Nearby Verified CSC Directory (Snapshot Examples) */}
      <div className="rounded-2xl bg-white border border-surface-border p-3.5 shadow-sm space-y-2.5">
        <div>
          <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-brand-700" />
            <span>{t.schemes.cscTitle}</span>
          </h3>
          <p className="text-[11px] text-slate-600 mt-0.5">{t.schemes.cscSubtitle}</p>
        </div>

        <div className="space-y-2">
          {cscCenters.map((csc) => (
            <div
              key={csc.id}
              className="rounded-xl bg-surface-bg border border-surface-border p-3 space-y-1 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="font-bold text-slate-900">{csc.name}</p>
                <a
                  href={csc.source_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold text-brand-700 shrink-0 inline-flex items-center gap-0.5"
                >
                  <span>{t.schemes.cscLocatorLink}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <p className="text-[11px] text-slate-600">
                {csc.district_city}, {csc.state} — {csc.address}
              </p>
              <p className="text-[11px] text-slate-700">{csc.services_summary}</p>
              <p className="text-[10.5px] text-saffron-600">{csc.contact_note}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
