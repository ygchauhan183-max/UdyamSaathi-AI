import { AlertCircle, CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";

export default function VerifyEmailView({ token, lang, onToggleLang, onContinue, t }) {
  const [state, setState] = useState("verifying"); // verifying | success | error
  const [message, setMessage] = useState("");
  const [errorCode, setErrorCode] = useState("");

  useEffect(() => {
    let active = true;
    if (!token) {
      setState("error");
      setErrorCode("invalid");
      setMessage(t.verifyView.missingToken);
      return undefined;
    }

    apiRequest(`/api/auth/verify-email?token=${encodeURIComponent(token)}`)
      .then((res) => {
        if (!active) return;
        setState("success");
        setMessage(lang === "hi" ? res.message_hi || t.verifyView.successDesc : res.message || t.verifyView.successDesc);
        onContinue(res.user, true); // silently refresh user state if logged in
      })
      .catch((err) => {
        if (!active) return;
        setState("error");
        setErrorCode(err?.data?.status || "invalid");
        setMessage(
          lang === "hi"
            ? err?.data?.error_hi || t.verifyView.errorDesc
            : err?.data?.error || t.verifyView.errorDesc
        );
      });

    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <div className="safe-top bg-espresso text-espresso-cream px-4 py-3 flex items-center justify-between gap-2 shrink-0">
        <div className="inline-flex items-center gap-2 font-bold text-sm min-w-0">
          <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-primary-on" />
          </div>
          <span className="truncate">{t.appName}</span>
        </div>
        <div className="inline-flex rounded-full bg-espresso-light border border-primary-border/30 p-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onToggleLang("en")}
            className={`px-3 py-1 rounded-full text-xs font-bold transition ${
              lang === "en" ? "bg-primary text-primary-on" : "text-espresso-cream/85"
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => onToggleLang("hi")}
            className={`px-3 py-1 rounded-full text-xs font-bold transition ${
              lang === "hi" ? "bg-primary text-primary-on" : "text-espresso-cream/85"
            }`}
          >
            हिं
          </button>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-5">
        <div className="w-full rounded-2xl bg-white border border-primary-border p-6 shadow-sm text-center space-y-4">
          {state === "verifying" && (
            <>
              <div className="mx-auto h-14 w-14 rounded-2xl bg-primary-soft border border-primary-border flex items-center justify-center">
                <Loader2 className="w-7 h-7 text-accent-dark animate-spin" />
              </div>
              <h2 className="text-base font-bold text-surface-ink">{t.verifyView.verifyingTitle}</h2>
              <p className="text-xs text-surface-muted leading-relaxed">{t.verifyView.verifyingDesc}</p>
            </>
          )}

          {state === "success" && (
            <>
              <div className="mx-auto h-14 w-14 rounded-2xl bg-primary-soft border border-primary flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7 text-accent-dark" />
              </div>
              <h2 className="text-base font-bold text-surface-ink">{t.verifyView.successTitle}</h2>
              <p className="text-xs text-surface-muted leading-relaxed">{message || t.verifyView.successDesc}</p>
              <button
                type="button"
                onClick={() => onContinue(null, false)}
                className="w-full tap-target rounded-xl bg-primary text-primary-on text-sm font-bold py-3 px-4 hover:bg-primary-hover transition"
              >
                {t.verifyView.continueBtn}
              </button>
            </>
          )}

          {state === "error" && (
            <>
              <div className="mx-auto h-14 w-14 rounded-2xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center">
                <AlertCircle className="w-7 h-7 text-[#DC2626]" />
              </div>
              <h2 className="text-base font-bold text-[#DC2626]">
                {errorCode === "expired" ? t.verifyView.expiredTitle : t.verifyView.errorTitle}
              </h2>
              <p className="text-xs text-surface-muted leading-relaxed">{message}</p>
              <p className="text-[11.5px] text-surface-ink bg-primary-soft border border-primary-border rounded-xl p-3">
                {t.verifyView.resendHint}
              </p>
              <button
                type="button"
                onClick={() => onContinue(null, false)}
                className="w-full tap-target rounded-xl bg-espresso text-espresso-cream text-sm font-bold py-3 px-4 hover:bg-espresso-light transition"
              >
                {t.verifyView.continueBtn}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
