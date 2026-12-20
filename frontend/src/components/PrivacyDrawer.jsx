import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileCode2,
  FileText,
  Loader2,
  LogOut,
  Mail,
  Printer,
  Smartphone,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { apiRequest } from "../api/client";
import { validateEmailClient } from "../utils/emailValidation";
import {
  downloadJsonBackup,
  downloadPdfReport,
  downloadTxtReport,
  openPrintReport,
} from "../utils/exportReport";

export default function PrivacyDrawer({
  open,
  onClose,
  user,
  smtpConfigured,
  lang,
  onUserUpdated,
  onLoggedOut,
  t,
}) {
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [upgradeName, setUpgradeName] = useState(user?.display_name || "");
  const [upgradeEmail, setUpgradeEmail] = useState("");
  const [upgradePassword, setUpgradePassword] = useState("");
  const [upgradeEmailErr, setUpgradeEmailErr] = useState("");
  const [upgradeSuggestion, setUpgradeSuggestion] = useState(null);
  const [upgradePassErr, setUpgradePassErr] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [exportingFormat, setExportingFormat] = useState(null); // null | pdf | txt | print | json
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !user?.email_verify_sent_at || user?.email_verified) return;
    const sentMs = new Date(user.email_verify_sent_at).getTime();
    if (Number.isNaN(sentMs)) return;
    const rem = Math.ceil((sentMs + 60000 - Date.now()) / 1000);
    if (rem > 0) setCooldown(rem);
  }, [open, user?.email_verify_sent_at, user?.email_verified]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  if (!open) return null;

  const handleExport = async (format) => {
    setBusy(true);
    setExportingFormat(format);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const data = await apiRequest("/api/privacy/export");
      if (format === "pdf") {
        await downloadPdfReport(data, lang);
        setStatusMsg(t.privacy.exportDonePdf);
      } else if (format === "txt") {
        downloadTxtReport(data, lang);
        setStatusMsg(t.privacy.exportDoneTxt);
      } else if (format === "print") {
        openPrintReport(data, lang);
      } else {
        downloadJsonBackup(data);
        setStatusMsg(t.privacy.exportDoneJson);
      }
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
      setExportingFormat(null);
    }
  };

  const handleUpgrade = async (e) => {
    e.preventDefault();
    setErrorMsg("");
    setStatusMsg("");
    setUpgradeEmailErr("");
    setUpgradeSuggestion(null);
    setUpgradePassErr("");

    const check = validateEmailClient(upgradeEmail, lang);
    if (!check.valid) {
      setUpgradeEmailErr(check.message);
      setUpgradeSuggestion(check.suggestion);
      return;
    }
    if (upgradePassword.length < 8) {
      setUpgradePassErr(t.consent.passwordError);
      return;
    }

    setBusy(true);
    try {
      const res = await apiRequest("/api/auth/register", {
        method: "POST",
        body: {
          display_name: upgradeName || "Founder",
          username_or_email: check.normalized,
          password: upgradePassword,
          preferred_language: lang,
          consent_accepted: true,
          upgrade_guest: true,
        },
      });
      onUserUpdated(res.user);
      setStatusMsg(res.verification_notice || t.saved);
    } catch (err) {
      if (err?.data?.field === "email") {
        setUpgradeEmailErr(
          lang === "hi" ? err.data.error_hi || err.message : err.data.error_en || err.message
        );
        setUpgradeSuggestion(err.data.suggestion || null);
      } else if (err?.data?.field === "password") {
        setUpgradePassErr(err.message);
      } else {
        setErrorMsg(err.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleResendVerification = async () => {
    if (cooldown > 0) return;
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await apiRequest("/api/auth/resend-verification", { method: "POST" });
      if (res.user) onUserUpdated(res.user);
      if (res.retry_after_seconds) setCooldown(Number(res.retry_after_seconds));
      setStatusMsg(res.message || t.saved);
    } catch (err) {
      if (err?.status === 429 && err?.data?.retry_after_seconds) {
        setCooldown(Number(err.data.retry_after_seconds));
      }
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    setErrorMsg("");
    try {
      await apiRequest("/api/privacy/account", {
        method: "DELETE",
        body: { confirm_delete: true },
      });
      setConfirmDeleteOpen(false);
      onLoggedOut();
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    setBusy(true);
    try {
      await apiRequest("/api/auth/logout", { method: "POST" });
      onLoggedOut();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-espresso/60">
      <div className="w-full max-w-[380px] h-full bg-surface-bg p-4 overflow-y-auto shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-surface-ink">{t.privacy.title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="tap-target flex items-center justify-center rounded-full bg-white border border-surface-border hover:bg-primary-soft"
            aria-label={t.close}
          >
            <X className="w-5 h-5 text-surface-muted" />
          </button>
        </div>

        {/* Account & Honest Email Verification Status Badge */}
        <div className="rounded-2xl bg-white border border-surface-border p-3.5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-accent-dark">
            <UserCheck className="w-4 h-4" />
            <span>{user?.is_guest ? t.privacy.guestBadge : t.privacy.registeredBadge}</span>
          </div>
          <p className="text-sm font-bold text-surface-ink">{user?.display_name}</p>

          {!user?.is_guest && (
            <div className="space-y-2 pt-1">
              <p className="text-xs text-surface-muted break-all">{user?.username_or_email}</p>

              {user?.email_verified ? (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft border border-primary-border px-2.5 py-1 text-[11px] font-bold text-espresso">
                  <CheckCircle2 className="w-3.5 h-3.5 text-accent-dark" />
                  <span>{t.privacy.emailVerified}</span>
                </div>
              ) : (
                <div className="rounded-xl bg-primary-soft border border-primary-border p-2.5 space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-[11.5px] font-bold text-accent-dark">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{t.privacy.emailUnverified}</span>
                  </div>
                  {!smtpConfigured ? (
                    <p className="text-[11px] text-surface-ink leading-snug">
                      {t.privacy.smtpNotConfiguredNote}
                    </p>
                  ) : (
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={busy || cooldown > 0}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary text-primary-on px-2.5 py-1.5 text-[11px] font-bold hover:bg-primary-hover transition disabled:opacity-60"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>
                        {cooldown > 0
                          ? `${t.privacy.resendCooldownPrefix} ${cooldown}${t.privacy.resendSecondsSuffix}`
                          : t.privacy.resendVerifyBtn}
                      </span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {statusMsg && (
          <div className="rounded-xl bg-primary-soft border border-primary-border px-3 py-2 text-xs text-espresso font-medium">
            {statusMsg}
          </div>
        )}
        {errorMsg && (
          <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs text-[#DC2626]">
            {errorMsg}
          </div>
        )}

        {/* Upgrade Guest Account */}
        {user?.is_guest && (
          <form
            onSubmit={handleUpgrade}
            noValidate
            className="rounded-2xl bg-white border border-surface-border p-3.5 space-y-2.5"
          >
            <h3 className="text-xs font-bold text-surface-ink">{t.privacy.upgradeTitle}</h3>
            <p className="text-[11.5px] text-surface-muted">{t.privacy.upgradeDesc}</p>
            <input
              type="text"
              required
              value={upgradeName}
              onChange={(e) => setUpgradeName(e.target.value)}
              placeholder={t.consent.displayName}
              className="w-full tap-target rounded-xl border border-surface-border px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-accent-dark"
            />
            <div className="space-y-1">
              <input
                type="email"
                required
                value={upgradeEmail}
                onChange={(e) => {
                  setUpgradeEmail(e.target.value);
                  if (upgradeEmailErr) {
                    setUpgradeEmailErr("");
                    setUpgradeSuggestion(null);
                  }
                }}
                placeholder={t.consent.usernameOrEmail}
                className={`w-full tap-target rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 ${
                  upgradeEmailErr
                    ? "border-[#DC2626] bg-[#FEF2F2]/40 focus:ring-[#DC2626]"
                    : "border-surface-border focus:ring-accent-dark"
                }`}
              />
              {upgradeEmailErr && (
                <div className="text-[11px] font-medium text-[#DC2626] flex flex-wrap gap-1">
                  <span>{upgradeEmailErr}</span>
                  {upgradeSuggestion && (
                    <button
                      type="button"
                      onClick={() => {
                        setUpgradeEmail(upgradeSuggestion);
                        setUpgradeEmailErr("");
                        setUpgradeSuggestion(null);
                      }}
                      className="underline font-bold text-accent-dark"
                    >
                      {t.consent.useSuggestion} {upgradeSuggestion}
                    </button>
                  )}
                </div>
              )}
              <p className="text-[10px] text-surface-muted leading-snug">{t.consent.emailHint}</p>
            </div>
            <div className="space-y-1">
              <input
                type="password"
                required
                minLength={8}
                value={upgradePassword}
                onChange={(e) => setUpgradePassword(e.target.value)}
                placeholder={t.consent.password}
                className={`w-full tap-target rounded-xl border px-3 py-2 text-xs focus:outline-none focus:ring-2 ${
                  upgradePassErr
                    ? "border-[#DC2626] bg-[#FEF2F2]/40 focus:ring-[#DC2626]"
                    : "border-surface-border focus:ring-accent-dark"
                }`}
              />
              {upgradePassErr && (
                <p className="text-[11px] font-medium text-[#DC2626]">{upgradePassErr}</p>
              )}
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full tap-target rounded-xl bg-primary text-primary-on text-xs font-bold py-2.5 hover:bg-primary-hover transition"
            >
              {t.consent.registerBtn}
            </button>
          </form>
        )}

        {/* PWA Home Screen Tip */}
        <div className="rounded-2xl bg-primary-soft/80 border border-primary-border p-3.5 space-y-1">
          <div className="flex items-center gap-2 text-xs font-bold text-espresso">
            <Smartphone className="w-4 h-4 text-accent-dark" />
            <span>{t.privacy.pwaTipTitle}</span>
          </div>
          <p className="text-[11.5px] text-surface-ink leading-relaxed">{t.privacy.pwaTipDesc}</p>
        </div>

        {/* DPDP Export Card (PDF, TXT, Print Fallback, JSON Backup) */}
        <div className="rounded-2xl bg-white border border-primary-border p-3.5 shadow-sm space-y-2.5">
          <div>
            <h3 className="text-xs font-bold text-surface-ink flex items-center gap-1.5">
              <Download className="w-4 h-4 text-accent-dark" />
              <span>{t.privacy.exportCardTitle}</span>
            </h3>
            <p className="text-[11px] text-surface-muted mt-0.5 leading-snug">
              {t.privacy.exportCardDesc}
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleExport("pdf")}
            disabled={busy}
            className="w-full tap-target flex items-center justify-center gap-2 rounded-xl bg-primary text-primary-on text-xs font-bold py-2.5 px-3 hover:bg-primary-hover transition disabled:opacity-60 shadow-sm"
          >
            {exportingFormat === "pdf" ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
            <span>
              {exportingFormat === "pdf" ? t.privacy.exportPreparing : t.privacy.exportPdfBtn}
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleExport("txt")}
            disabled={busy}
            className="w-full tap-target flex items-center justify-center gap-2 rounded-xl bg-primary-soft border border-primary-border text-espresso text-xs font-bold py-2.5 px-3 hover:bg-primary/30 transition disabled:opacity-60"
          >
            {exportingFormat === "txt" ? (
              <Loader2 className="w-4 h-4 animate-spin text-accent-dark" />
            ) : (
              <FileText className="w-4 h-4 text-accent-dark" />
            )}
            <span>
              {exportingFormat === "txt" ? t.privacy.exportPreparing : t.privacy.exportTxtBtn}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => handleExport("print")}
              disabled={busy}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent-dark hover:text-espresso underline disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.privacy.exportPrintBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => handleExport("json")}
              disabled={busy}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-surface-muted hover:text-surface-ink disabled:opacity-50"
            >
              <FileCode2 className="w-3.5 h-3.5" />
              <span>{t.privacy.exportJsonBtn}</span>
            </button>
          </div>
        </div>

        {/* Account Sign Out & Delete */}
        <div className="space-y-2.5">
          <button
            type="button"
            onClick={handleLogout}
            disabled={busy}
            className="w-full tap-target flex items-center justify-center gap-2 rounded-xl bg-white border border-surface-border text-surface-ink text-xs font-bold py-3 hover:bg-primary-soft/50"
          >
            <LogOut className="w-4 h-4 text-surface-muted" />
            <span>{t.privacy.logoutBtn}</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteOpen(true)}
            disabled={busy}
            className="w-full tap-target flex items-center justify-center gap-2 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] text-xs font-bold py-3 hover:bg-red-100"
          >
            <Trash2 className="w-4 h-4" />
            <span>{t.privacy.deleteBtn}</span>
          </button>
        </div>

        {confirmDeleteOpen && (
          <div className="rounded-2xl bg-white border-2 border-[#DC2626] p-4 space-y-3 shadow-lg">
            <h4 className="text-sm font-bold text-[#DC2626]">{t.privacy.deleteConfirmTitle}</h4>
            <p className="text-xs text-surface-muted leading-relaxed">{t.privacy.deleteConfirmDesc}</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="tap-target rounded-xl border border-surface-border text-xs font-bold text-surface-ink"
              >
                {t.privacy.cancel}
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={busy}
                className="tap-target rounded-xl bg-[#DC2626] text-white text-xs font-bold"
              >
                {t.privacy.confirmDeleteBtn}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
