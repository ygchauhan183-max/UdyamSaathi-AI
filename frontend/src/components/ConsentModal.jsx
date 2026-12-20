import { ShieldCheck, Sparkles } from "lucide-react";
import { useState } from "react";
import { apiRequest } from "../api/client";
import { validateEmailClient } from "../utils/emailValidation";

export default function ConsentModal({
  lang,
  onToggleLang,
  onAuthenticated,
  verifyBanner,
  t,
}) {
  const [consentChecked, setConsentChecked] = useState(true);
  const [mode, setMode] = useState("guest"); // guest | login | register
  const [displayName, setDisplayName] = useState("");
  const [usernameOrEmail, setUsernameOrEmail] = useState("");
  const [password, setPassword] = useState("");
  const [emailError, setEmailError] = useState("");
  const [emailSuggestion, setEmailSuggestion] = useState(null);
  const [passwordError, setPasswordError] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleEmailBlur = async () => {
    if (!usernameOrEmail.trim()) {
      setEmailError("");
      setEmailSuggestion(null);
      return;
    }
    const localCheck = validateEmailClient(usernameOrEmail, lang);
    if (!localCheck.valid) {
      setEmailError(localCheck.message);
      setEmailSuggestion(localCheck.suggestion);
      return;
    }
    setEmailError("");
    setEmailSuggestion(null);
    // For Create Account, run backend check on blur (includes DNS MX check)
    if (mode === "register") {
      try {
        await apiRequest("/api/auth/check-email", {
          method: "POST",
          body: { email: usernameOrEmail, preferred_language: lang },
        });
        setEmailError("");
        setEmailSuggestion(null);
      } catch (err) {
        if (err.status === 400 && err.data?.field === "email") {
          setEmailError(lang === "hi" ? err.data.error_hi || err.message : err.data.error_en || err.message);
          setEmailSuggestion(err.data.suggestion || null);
        }
      }
    }
  };

  const handlePasswordBlur = () => {
    if (mode === "register" && password && password.length < 8) {
      setPasswordError(t.consent.passwordError);
    } else {
      setPasswordError("");
    }
  };

  const handleGuest = async () => {
    if (!consentChecked) {
      setError(t.consent.acceptLabel);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest("/api/auth/guest", {
        method: "POST",
        body: { preferred_language: lang, consent_accepted: true },
      });
      onAuthenticated(data);
    } catch (err) {
      console.error("[Guest Demo Mode error]", {
        status: err?.status,
        message: err?.message,
        cause: err?.cause,
      });
      setError(
        err?.isNetworkError
          ? err.message
          : err?.message && !/failed to fetch/i.test(err.message)
          ? err.message
          : "Cannot reach the UdyamSaathi backend on port 5000. Run start_app.bat (or start backend/run.py), then try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitAuth = async (e) => {
    e.preventDefault();
    setError("");
    setEmailError("");
    setEmailSuggestion(null);
    setPasswordError("");

    if (mode === "register" && !consentChecked) {
      setError(t.consent.acceptLabel);
      return;
    }

    const clientEmail = validateEmailClient(usernameOrEmail, lang);
    if (!clientEmail.valid) {
      setEmailError(clientEmail.message);
      setEmailSuggestion(clientEmail.suggestion);
      return;
    }

    if (mode === "register" && password.length < 8) {
      setPasswordError(t.consent.passwordError);
      return;
    }

    setLoading(true);
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        mode === "login"
          ? { username_or_email: clientEmail.normalized, password }
          : {
              display_name: displayName,
              username_or_email: clientEmail.normalized,
              password,
              preferred_language: lang,
              consent_accepted: consentChecked,
            };
      const data = await apiRequest(endpoint, { method: "POST", body: payload });
      onAuthenticated(data);
    } catch (err) {
      console.error(`[Auth ${mode} error]`, {
        status: err?.status,
        message: err?.message,
        cause: err?.cause,
      });
      if (err?.data?.field === "email") {
        setEmailError(
          lang === "hi"
            ? err.data.error_hi || err.message
            : err.data.error_en || err.message
        );
        setEmailSuggestion(err.data.suggestion || null);
      } else if (err?.data?.field === "password") {
        setPasswordError(err.message);
      } else {
        setError(
          err?.isNetworkError
            ? err.message
            : err?.message && !/failed to fetch/i.test(err.message)
            ? err.message
            : "Cannot reach the UdyamSaathi backend on port 5000. Run start_app.bat (or start backend/run.py), then try again."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0">
      {/* Deep Espresso Welcome Top Bar so title & toggle are never clipped */}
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

      <div className="flex-1 overflow-y-auto p-4 space-y-4 phone-scrollbar">
        {verifyBanner && (
          <div
            className={`rounded-xl border px-3 py-2 text-xs font-medium ${
              verifyBanner.type === "error"
                ? "bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]"
                : "bg-primary-soft border-primary-border text-espresso"
            }`}
          >
            {verifyBanner.text}
          </div>
        )}

        <div className="rounded-2xl bg-white border border-surface-border p-4 shadow-sm space-y-3">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 shrink-0 text-accent-dark" />
            <div>
              <h2 className="text-base font-bold text-surface-ink">{t.consent.title}</h2>
              <p className="text-xs text-surface-muted">{t.consent.subtitle}</p>
            </div>
          </div>

          <ul className="space-y-2 text-xs text-surface-ink bg-primary-soft/80 rounded-xl p-3 border border-primary-border">
            {t.consent.bullets.map((b, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-accent-dark shrink-0" />
                <span>{b}</span>
              </li>
            ))}
          </ul>

          <label className="flex items-start gap-2.5 cursor-pointer py-1">
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="mt-0.5 h-5 w-5 rounded border-surface-border focus:ring-accent-dark"
            />
            <span className="text-xs font-medium text-surface-ink">{t.consent.acceptLabel}</span>
          </label>

          {error && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs text-[#DC2626]">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleGuest}
            disabled={loading}
            className="w-full tap-target rounded-xl bg-primary text-primary-on font-bold text-sm py-3 px-4 hover:bg-primary-hover active:scale-[0.99] transition disabled:opacity-60 shadow-sm"
          >
            {loading && mode === "guest" ? t.saving : t.consent.guestBtn}
          </button>
        </div>

        {/* Optional Account Login / Register */}
        <div className="rounded-2xl bg-white border border-surface-border p-4 shadow-sm space-y-3">
          <div className="grid grid-cols-2 gap-1.5 bg-primary-soft/60 p-1 rounded-xl border border-primary-border">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
                setEmailError("");
                setPasswordError("");
                setEmailSuggestion(null);
              }}
              className={`tap-target rounded-lg text-xs font-bold transition ${
                mode === "login" ? "bg-primary text-primary-on shadow-sm" : "text-surface-muted"
              }`}
            >
              {t.consent.loginTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
                setEmailError("");
                setPasswordError("");
                setEmailSuggestion(null);
              }}
              className={`tap-target rounded-lg text-xs font-bold transition ${
                mode === "register" ? "bg-primary text-primary-on shadow-sm" : "text-surface-muted"
              }`}
            >
              {t.consent.registerTab}
            </button>
          </div>

          {(mode === "login" || mode === "register") && (
            <form onSubmit={handleSubmitAuth} noValidate className="space-y-2.5">
              {mode === "register" && (
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t.consent.displayName}
                  className="w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-sm text-surface-ink focus:outline-none focus:ring-2 focus:ring-accent-dark"
                />
              )}

              <div className="space-y-1">
                <input
                  type="email"
                  required
                  value={usernameOrEmail}
                  onChange={(e) => {
                    setUsernameOrEmail(e.target.value);
                    if (emailError) {
                      setEmailError("");
                      setEmailSuggestion(null);
                    }
                  }}
                  onBlur={handleEmailBlur}
                  placeholder={t.consent.usernameOrEmail}
                  aria-invalid={Boolean(emailError)}
                  className={`w-full tap-target rounded-xl border px-3 py-2 text-sm text-surface-ink focus:outline-none focus:ring-2 ${
                    emailError
                      ? "border-[#DC2626] bg-[#FEF2F2]/40 focus:ring-[#DC2626]"
                      : "border-surface-border focus:ring-accent-dark"
                  }`}
                />
                {emailError && (
                  <div className="text-[11.5px] font-medium text-[#DC2626] px-1 flex flex-wrap items-center gap-1.5">
                    <span>{emailError}</span>
                    {emailSuggestion && (
                      <button
                        type="button"
                        onClick={() => {
                          setUsernameOrEmail(emailSuggestion);
                          setEmailError("");
                          setEmailSuggestion(null);
                        }}
                        className="underline font-bold text-accent-dark hover:text-espresso"
                      >
                        {t.consent.useSuggestion} {emailSuggestion}
                      </button>
                    )}
                  </div>
                )}
                {mode === "register" && !emailError && (
                  <p className="text-[10.5px] text-surface-muted leading-snug px-1">
                    {t.consent.emailHint}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError && e.target.value.length >= 8) {
                      setPasswordError("");
                    }
                  }}
                  onBlur={handlePasswordBlur}
                  placeholder={t.consent.password}
                  aria-invalid={Boolean(passwordError)}
                  className={`w-full tap-target rounded-xl border px-3 py-2 text-sm text-surface-ink focus:outline-none focus:ring-2 ${
                    passwordError
                      ? "border-[#DC2626] bg-[#FEF2F2]/40 focus:ring-[#DC2626]"
                      : "border-surface-border focus:ring-accent-dark"
                  }`}
                />
                {passwordError && (
                  <p className="text-[11.5px] font-medium text-[#DC2626] px-1">{passwordError}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full tap-target rounded-xl bg-espresso text-espresso-cream font-bold text-sm py-2.5 px-4 hover:bg-espresso-light transition disabled:opacity-60"
              >
                {loading
                  ? t.saving
                  : mode === "login"
                  ? t.consent.signInBtn
                  : t.consent.registerBtn}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
