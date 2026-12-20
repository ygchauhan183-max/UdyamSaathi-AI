import { Smartphone, WifiOff } from "lucide-react";

export default function MobileShell({ children, isOnline, t }) {
  return (
    <div className="min-h-[100dvh] w-full bg-surface-bg sm:bg-[#F7F3E3] flex items-center justify-center sm:p-5 lg:gap-8">
      {/* Desktop Companion Guide */}
      <aside className="hidden lg:flex flex-col max-w-sm rounded-3xl bg-white border border-primary-border p-6 shadow-sm space-y-4">
        <div className="inline-flex items-center gap-2 rounded-full bg-primary-soft border border-primary-border px-3 py-1 text-xs font-bold text-espresso w-fit">
          <Smartphone className="w-4 h-4 text-accent-dark" />
          <span>{t.pwaShellLabel} (420px)</span>
        </div>
        <div>
          <h2 className="text-lg font-bold text-surface-ink">{t.desktopGuide.heading}</h2>
          <p className="text-sm text-surface-muted mt-1">{t.desktopGuide.subtitle}</p>
        </div>
        <ul className="space-y-2.5 text-xs text-surface-ink">
          {t.desktopGuide.points.map((pt, i) => (
            <li key={i} className="flex items-start gap-2">
              <span className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0" />
              <span>{pt}</span>
            </li>
          ))}
        </ul>
      </aside>

      {/* Smartphone Frame on Desktop / Full-Screen Native App on Mobile */}
      <div className="relative w-full h-[100dvh] sm:w-[420px] sm:h-[820px] sm:max-h-[92vh] bg-surface-bg sm:rounded-[34px] sm:border-[6px] sm:border-espresso sm:shadow-2xl flex flex-col overflow-hidden">
        {/* Subtle Phone Status Bar (visible on desktop frame) */}
        <div className="hidden sm:flex items-center justify-between px-5 py-2 bg-espresso text-espresso-cream text-[11px] font-medium shrink-0 border-b border-white/10">
          <span>UdyamSaathi PWA</span>
          <span className="flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${isOnline ? "bg-primary-dot" : "bg-red-400"}`}
            />
            {isOnline ? t.onlineStatus : t.offlineStatus}
          </span>
        </div>

        {/* Offline Banner */}
        {!isOnline && (
          <div className="flex items-center gap-2 bg-primary-soft border-b border-primary-border px-3 py-2 text-xs text-espresso shrink-0">
            <WifiOff className="w-4 h-4 shrink-0 text-accent-dark" />
            <span>{t.offlineBanner}</span>
          </div>
        )}

        {children}
      </div>
    </div>
  );
}
