import { useEffect, useState } from "react";
import { apiRequest, clearCsrfToken, setCsrfToken } from "./api/client";
import BottomNav from "./components/BottomNav";
import ConsentModal from "./components/ConsentModal";
import Header from "./components/Header";
import MobileShell from "./components/MobileShell";
import PrivacyDrawer from "./components/PrivacyDrawer";
import VerifyEmailView from "./components/VerifyEmailView";
import { T } from "./i18n/translations";
import FundComplyTab from "./tabs/FundComplyTab";
import PlanTab from "./tabs/PlanTab";
import RunTab from "./tabs/RunTab";
import SaathiTab from "./tabs/SaathiTab";
import ValidateTab from "./tabs/ValidateTab";

export default function App() {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [aiStatus, setAiStatus] = useState({ ai_mode: "demo_fallback", gemini_configured: false });
  const [smtpConfigured, setSmtpConfigured] = useState(false);
  const [verifyBanner, setVerifyBanner] = useState(null);
  const [dismissedUnverifiedStrip, setDismissedUnverifiedStrip] = useState(false);
  const [verifyRouteToken, setVerifyRouteToken] = useState(() => {
    if (typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    if (window.location.pathname === "/verify-email") {
      return params.get("token") || "";
    }
    return params.get("verify_token") || null;
  });
  const [lang, setLang] = useState("en");
  const [activeTab, setActiveTab] = useState("saathi");
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const t = T[lang] || T.en;

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest("/api/auth/me")
      .then((data) => {
        if (!active) return;
        if (data.csrf_token) setCsrfToken(data.csrf_token);
        if (data.ai_status) setAiStatus(data.ai_status);
        if (typeof data.smtp_configured === "boolean") setSmtpConfigured(data.smtp_configured);
        if (data.authenticated && data.user) {
          setUser(data.user);
          setProfile(data.profile);
          setLang(data.user.preferred_language || "en");
          if (data.profile?.current_step) {
            setActiveTab(data.profile.current_step);
          }
        }
      })
      .catch((err) => {
        if (err && err.status !== 401 && err.status !== 403) {
          console.warn("[Session check]", err.message || err);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleLang = async (nextLang) => {
    setLang(nextLang);
    if (user) {
      try {
        const res = await apiRequest("/api/auth/preferences", {
          method: "PATCH",
          body: { preferred_language: nextLang },
        });
        setUser(res.user);
      } catch {
        // Keep UI responsive even if offline
      }
    }
  };

  const handleSelectTab = async (tabId) => {
    setActiveTab(tabId);
    if (user) {
      try {
        const res = await apiRequest("/api/chat/profile", {
          method: "PUT",
          body: { current_step: tabId },
        });
        setProfile(res.profile);
      } catch {
        // Offline safe
      }
    }
  };

  const handleAuthenticated = (data) => {
    if (data.csrf_token) setCsrfToken(data.csrf_token);
    if (data.ai_status) setAiStatus(data.ai_status);
    if (typeof data.smtp_configured === "boolean") setSmtpConfigured(data.smtp_configured);
    setUser(data.user);
    setProfile(data.profile);
    setLang(data.user?.preferred_language || lang);
    setActiveTab(data.profile?.current_step || "saathi");
    if (data.verification_notice) {
      setVerifyBanner({ type: "info", text: data.verification_notice });
      setPrivacyOpen(true);
    }
  };

  const handleVerifyContinue = (verifiedUser, silentOnly) => {
    if (verifiedUser && user && verifiedUser.id === user.id) {
      setUser(verifiedUser);
    }
    if (!silentOnly) {
      window.history.replaceState({}, "", "/");
      setVerifyRouteToken(null);
    }
  };

  const handleLoggedOut = () => {
    clearCsrfToken();
    setUser(null);
    setProfile(null);
    setPrivacyOpen(false);
    setVerifyBanner(null);
    setDismissedUnverifiedStrip(false);
    setActiveTab("saathi");
  };

  return (
    <MobileShell isOnline={isOnline} t={t}>
      {verifyRouteToken !== null ? (
        <VerifyEmailView
          token={verifyRouteToken}
          lang={lang}
          onToggleLang={handleToggleLang}
          onContinue={handleVerifyContinue}
          t={t}
        />
      ) : loading ? (
        <div className="flex-1 flex items-center justify-center text-xs font-bold text-accent-dark">
          {t.appName}...
        </div>
      ) : !user ? (
        <ConsentModal
          lang={lang}
          onToggleLang={handleToggleLang}
          onAuthenticated={handleAuthenticated}
          verifyBanner={verifyBanner}
          t={t}
        />
      ) : (
        <>
          <Header
            lang={lang}
            onToggleLang={handleToggleLang}
            onOpenPrivacy={() => setPrivacyOpen(true)}
            t={t}
          />

          <main className="flex-1 flex flex-col min-h-0">
            {!user.is_guest && !user.email_verified && !dismissedUnverifiedStrip && !verifyBanner && (
              <div className="mx-3.5 mt-2 rounded-xl border border-primary-border bg-primary-soft px-3 py-1.5 text-[11px] text-espresso flex items-center justify-between gap-2">
                <span>
                  {t.privacy.unverifiedStrip}{" "}
                  <button
                    type="button"
                    onClick={() => setPrivacyOpen(true)}
                    className="font-bold underline text-accent-dark"
                  >
                    {t.privacy.openSettingsLink}
                  </button>
                </span>
                <button
                  type="button"
                  onClick={() => setDismissedUnverifiedStrip(true)}
                  className="font-bold text-xs px-1"
                  aria-label={t.dismissLabel}
                >
                  ×
                </button>
              </div>
            )}

            {verifyBanner && (
              <div
                className={`mx-3.5 mt-2 rounded-xl border px-3 py-2 text-[11.5px] font-medium flex items-center justify-between gap-2 ${
                  verifyBanner.type === "error"
                    ? "bg-[#FEF2F2] border-[#FECACA] text-[#DC2626]"
                    : "bg-primary-soft border-primary-border text-espresso"
                }`}
              >
                <span>{verifyBanner.text}</span>
                <button
                  type="button"
                  onClick={() => setVerifyBanner(null)}
                  className="font-bold text-xs px-1"
                  aria-label={t.dismissLabel}
                >
                  ×
                </button>
              </div>
            )}

            {activeTab === "saathi" && (
              <SaathiTab
                profile={profile}
                onProfileUpdated={setProfile}
                aiStatus={aiStatus}
                lang={lang}
                t={t}
              />
            )}
            {activeTab === "validate" && <ValidateTab lang={lang} t={t} />}
            {activeTab === "plan" && <PlanTab lang={lang} t={t} />}
            {activeTab === "schemes" && <FundComplyTab lang={lang} t={t} />}
            {activeTab === "run" && <RunTab lang={lang} t={t} />}
          </main>

          <BottomNav activeTab={activeTab} onSelectTab={handleSelectTab} t={t} />

          <PrivacyDrawer
            open={privacyOpen}
            onClose={() => setPrivacyOpen(false)}
            user={user}
            smtpConfigured={smtpConfigured}
            lang={lang}
            onUserUpdated={setUser}
            onLoggedOut={handleLoggedOut}
            t={t}
          />
        </>
      )}
    </MobileShell>
  );
}
