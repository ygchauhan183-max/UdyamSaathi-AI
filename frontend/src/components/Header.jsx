import { ShieldCheck, Sparkles } from "lucide-react";

export default function Header({ lang, onToggleLang, onOpenPrivacy, t }) {
  return (
    <header className="safe-top bg-espresso text-espresso-cream px-3.5 pt-3 pb-3 flex items-center justify-between gap-2 shadow-sm shrink-0">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center shrink-0 shadow-sm">
          <Sparkles className="w-5 h-5 text-primary-on" />
        </div>
        <div className="min-w-0">
          <h1 className="text-sm font-bold leading-snug truncate text-espresso-cream">
            {t.appName}
          </h1>
          <p className="text-[11px] text-primary-border/90 truncate">{t.tagline}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {/* Live Bilingual Toggle (EN | हिं) */}
        <div
          className="inline-flex rounded-full bg-espresso-light p-0.5 border border-primary-border/30"
          role="group"
          aria-label="Language toggle"
        >
          <button
            type="button"
            onClick={() => onToggleLang("en")}
            className={`px-2.5 py-1.5 rounded-full text-xs font-bold transition min-h-[34px] ${
              lang === "en"
                ? "bg-primary text-primary-on shadow-sm"
                : "text-espresso-cream/85 hover:text-espresso-cream"
            }`}
          >
            EN
          </button>
          <button
            type="button"
            onClick={() => onToggleLang("hi")}
            className={`px-2.5 py-1.5 rounded-full text-xs font-bold transition min-h-[34px] ${
              lang === "hi"
                ? "bg-primary text-primary-on shadow-sm"
                : "text-espresso-cream/85 hover:text-espresso-cream"
            }`}
          >
            हिं
          </button>
        </div>

        {/* Settings / Privacy Drawer Button */}
        <button
          type="button"
          onClick={onOpenPrivacy}
          aria-label={t.privacyAriaLabel}
          className="tap-target flex items-center justify-center rounded-xl bg-espresso-light border border-primary-border/30 hover:bg-primary hover:text-primary-on text-espresso-cream transition"
        >
          <ShieldCheck className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
}
