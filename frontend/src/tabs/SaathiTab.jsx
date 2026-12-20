import { ChevronDown, ChevronUp, Mic, Send, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../api/client";
import ReadAloudButton from "../components/ReadAloudButton";
import SafetyBanner from "../components/SafetyBanner";
import VoiceModal from "../components/VoiceModal";
import { isSpeechRecognitionSupported, startVoiceRecognition } from "../utils/speech";

export default function SaathiTab({ profile, onProfileUpdated, aiStatus, lang, t }) {
  const [profileOpen, setProfileOpen] = useState(!profile?.business_name);
  const [form, setForm] = useState({
    business_name: profile?.business_name || "",
    category: profile?.category || "food_home_kitchen",
    state_city: profile?.state_city || "",
    budget_inr: profile?.budget_inr ?? 0,
    skills_summary: profile?.skills_summary || "",
    target_customers: profile?.target_customers || "",
    stage: profile?.stage || "idea",
  });
  const [profileStatus, setProfileStatus] = useState("");

  const [messages, setMessages] = useState([]);
  const [sessionId, setSessionId] = useState(null);
  const [inputText, setInputText] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);
  const [warningMsg, setWarningMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const recognitionRef = useRef(null);
  const chatEndRef = useRef(null);

  useEffect(() => {
    setForm({
      business_name: profile?.business_name || "",
      category: profile?.category || "food_home_kitchen",
      state_city: profile?.state_city || "",
      budget_inr: profile?.budget_inr ?? 0,
      skills_summary: profile?.skills_summary || "",
      target_customers: profile?.target_customers || "",
      stage: profile?.stage || "idea",
    });
  }, [profile]);

  useEffect(() => {
    let active = true;
    apiRequest("/api/chat/sessions")
      .then((data) => {
        if (!active) return;
        setSessionId(data.active_session?.id || null);
        setMessages(data.messages || []);
      })
      .catch((err) => {
        if (active) setErrorMsg(err.message);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileStatus(t.saving);
    setWarningMsg("");
    setErrorMsg("");
    try {
      const res = await apiRequest("/api/chat/profile", {
        method: "PUT",
        body: {
          ...form,
          budget_inr: Number(form.budget_inr) || 0,
          current_step: "saathi",
        },
      });
      onProfileUpdated(res.profile);
      if (res.redaction_warning) setWarningMsg(res.redaction_warning);
      setProfileStatus(t.saved);
      setTimeout(() => setProfileStatus(""), 2500);
    } catch (err) {
      setProfileStatus("");
      setErrorMsg(err.message);
    }
  };

  const sendMessage = async (textOverride) => {
    const text = (textOverride ?? inputText).trim();
    if (!text || sending) return;
    setSending(true);
    setWarningMsg("");
    setErrorMsg("");
    if (!textOverride) setInputText("");

    try {
      const res = await apiRequest("/api/chat/message", {
        method: "POST",
        body: {
          session_id: sessionId,
          message: text,
          language: lang,
        },
      });
      setSessionId(res.session?.id || sessionId);
      setMessages((prev) => [...prev, res.user_message, res.assistant_message]);
      if (res.redaction_warning) {
        setWarningMsg(res.redaction_warning);
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleMicPress = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setVoiceModalOpen(true);
      return;
    }
    setListening(true);
    const rec = startVoiceRecognition({
      lang,
      onResult: (transcript) => {
        setListening(false);
        if (transcript) {
          setInputText(transcript);
        } else {
          setVoiceModalOpen(true);
        }
      },
      onError: () => {
        setListening(false);
        setVoiceModalOpen(true);
      },
      onEnd: () => setListening(false),
    });
    if (!rec) {
      setListening(false);
      setVoiceModalOpen(true);
    }
    recognitionRef.current = rec;
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3 phone-scrollbar">
        <SafetyBanner text={t.safetyBanner} />

        {/* AI Mode Indicator */}
        <div className="flex items-center justify-between rounded-xl bg-white border border-surface-border px-3 py-1.5 text-[11px] text-slate-600">
          <span className="flex items-center gap-1.5 font-medium">
            <Sparkles className="w-3.5 h-3.5 text-brand-600 shrink-0" />
            <span>{aiStatus?.gemini_configured ? t.liveAiBadge : t.demoAiBadge}</span>
          </span>
        </div>

        {/* Collapsible Onboarding Business Profile Card */}
        <div className="rounded-2xl bg-white border border-surface-border shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="w-full tap-target px-3.5 py-2.5 flex items-center justify-between text-left bg-brand-50/50"
          >
            <div>
              <h2 className="text-xs font-bold text-brand-800">{t.saathi.onboardingTitle}</h2>
              <p className="text-[11px] text-slate-600 truncate max-w-[260px]">
                {form.business_name
                  ? `${form.business_name}${form.state_city ? ` • ${form.state_city}` : ""}`
                  : t.saathi.businessNamePh}
              </p>
            </div>
            {profileOpen ? (
              <ChevronUp className="w-4 h-4 text-brand-700" />
            ) : (
              <ChevronDown className="w-4 h-4 text-brand-700" />
            )}
          </button>

          {profileOpen && (
            <form onSubmit={handleSaveProfile} className="p-3.5 space-y-2.5 border-t border-surface-border">
              <div className="grid grid-cols-1 gap-2">
                <label className="text-[11px] font-semibold text-slate-700">
                  {t.saathi.businessName}
                  <input
                    type="text"
                    value={form.business_name}
                    onChange={(e) => setForm({ ...form, business_name: e.target.value })}
                    placeholder={t.saathi.businessNamePh}
                    className="mt-1 w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs font-normal"
                  />
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    {t.saathi.stateCity}
                    <input
                      type="text"
                      value={form.state_city}
                      onChange={(e) => setForm({ ...form, state_city: e.target.value })}
                      placeholder={t.saathi.stateCityPh}
                      className="mt-1 w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs font-normal"
                    />
                  </label>
                  <label className="text-[11px] font-semibold text-slate-700">
                    {t.saathi.budget}
                    <input
                      type="number"
                      min="0"
                      value={form.budget_inr}
                      onChange={(e) => setForm({ ...form, budget_inr: e.target.value })}
                      className="mt-1 w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs font-normal"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="text-[11px] font-semibold text-slate-700">
                    {t.saathi.category}
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value })}
                      className="mt-1 w-full tap-target rounded-xl border border-surface-border bg-white px-2.5 py-2 text-xs font-normal"
                    >
                      <option value="food_home_kitchen">{t.saathi.categories.food_home_kitchen}</option>
                      <option value="tailoring_crafts">{t.saathi.categories.tailoring_crafts}</option>
                      <option value="micro_retail">{t.saathi.categories.micro_retail}</option>
                      <option value="beauty_services">{t.saathi.categories.beauty_services}</option>
                      <option value="agri_allied">{t.saathi.categories.agri_allied}</option>
                    </select>
                  </label>
                  <label className="text-[11px] font-semibold text-slate-700">
                    {t.saathi.stage}
                    <select
                      value={form.stage}
                      onChange={(e) => setForm({ ...form, stage: e.target.value })}
                      className="mt-1 w-full tap-target rounded-xl border border-surface-border bg-white px-2.5 py-2 text-xs font-normal"
                    >
                      <option value="idea">{t.saathi.stages.idea}</option>
                      <option value="validating">{t.saathi.stages.validating}</option>
                      <option value="launching">{t.saathi.stages.launching}</option>
                      <option value="running">{t.saathi.stages.running}</option>
                    </select>
                  </label>
                </div>

                <label className="text-[11px] font-semibold text-slate-700">
                  {t.saathi.skills}
                  <input
                    type="text"
                    value={form.skills_summary}
                    onChange={(e) => setForm({ ...form, skills_summary: e.target.value })}
                    placeholder={t.saathi.skillsPh}
                    className="mt-1 w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs font-normal"
                  />
                </label>

                <label className="text-[11px] font-semibold text-slate-700">
                  {t.saathi.customers}
                  <input
                    type="text"
                    value={form.target_customers}
                    onChange={(e) => setForm({ ...form, target_customers: e.target.value })}
                    placeholder={t.saathi.customersPh}
                    className="mt-1 w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs font-normal"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs font-medium text-brand-700">{profileStatus}</span>
                <button
                  type="submit"
                  className="tap-target rounded-xl bg-primary text-primary-on text-xs font-bold px-4 py-2 hover:bg-primary-hover transition"
                >
                  {t.saathi.saveProfile}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Warning / Error */}
        {warningMsg && (
          <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs text-amber-900">
            {warningMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
            {errorMsg}
          </div>
        )}

        {/* Chat Messages */}
        <div className="space-y-2.5 pb-1">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-700">{t.saathi.chatTitle}</h3>
            <button
              type="button"
              onClick={() => setVoiceModalOpen(true)}
              className="text-[11px] font-semibold text-brand-700 underline"
            >
              {t.voiceFallbackTitle}
            </button>
          </div>

          {messages.map((msg) => {
            const isUser = msg.role === "user";
            return (
              <div key={msg.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap shadow-sm ${
                    isUser
                      ? "bg-primary text-primary-on font-medium rounded-br-sm"
                      : "bg-white border border-surface-border text-surface-ink rounded-bl-sm"
                  }`}
                >
                  <p>{msg.content_text}</p>
                  {!isUser && (
                    <div className="mt-2 flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                      <ReadAloudButton
                        text={msg.content_text}
                        lang={lang}
                        label={t.readAloud}
                        stopLabel={t.stopListening}
                        startingLabel={t.startingSpeech}
                      />
                      {msg.uncertainty_flag && (
                        <span className="text-[10px] font-medium text-saffron-600">
                          {t.verifyOfficially}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>
      </div>

      {/* Chat Composer */}
      <div className="bg-white border-t border-surface-border p-2.5 flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleMicPress}
          aria-label={t.saathi.speakBtn}
          className={`tap-target flex items-center justify-center rounded-xl px-3 transition ${
            listening
              ? "bg-[#DC2626] text-white animate-pulse"
              : "bg-primary-soft text-accent-dark border border-primary-border hover:bg-primary/30"
          }`}
        >
          <Mic className="w-5 h-5" />
        </button>

        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder={t.saathi.inputPh}
          className="flex-1 tap-target rounded-xl border border-surface-border bg-surface-bg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-brand-500"
        />

        <button
          type="button"
          onClick={() => sendMessage()}
          disabled={sending || !inputText.trim()}
          aria-label={t.saathi.sendBtn}
          className="tap-target flex items-center justify-center rounded-xl bg-primary text-primary-on px-3.5 hover:bg-primary-hover disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>

      <VoiceModal
        open={voiceModalOpen}
        onClose={() => setVoiceModalOpen(false)}
        onSelectPrompt={(prompt) => sendMessage(prompt)}
        lang={lang}
        t={t}
      />
    </div>
  );
}
