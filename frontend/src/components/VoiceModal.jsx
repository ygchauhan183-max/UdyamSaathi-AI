import { Mic, X } from "lucide-react";
import { SAMPLE_VOICE_PROMPTS } from "../i18n/translations";

export default function VoiceModal({ open, onClose, onSelectPrompt, lang, t }) {
  if (!open) return null;
  const prompts = SAMPLE_VOICE_PROMPTS[lang] || SAMPLE_VOICE_PROMPTS.en;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-espresso/60 p-3">
      <div className="w-full max-w-[400px] rounded-2xl bg-white p-4 shadow-xl border border-primary-border">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2 text-accent-dark font-bold text-sm">
            <Mic className="w-4 h-4" />
            <span>{t.voiceFallbackTitle}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="tap-target flex items-center justify-center rounded-full hover:bg-primary-soft"
            aria-label={t.close}
          >
            <X className="w-5 h-5 text-surface-muted" />
          </button>
        </div>
        <p className="text-xs text-surface-muted mb-3 leading-relaxed">{t.voiceFallbackDesc}</p>
        <div className="space-y-2">
          {prompts.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => {
                onSelectPrompt(prompt);
                onClose();
              }}
              className="w-full tap-target text-left rounded-xl border border-primary-border bg-primary-soft/70 px-3 py-2.5 text-xs font-medium text-surface-ink hover:bg-primary-soft transition"
            >
              “{prompt}”
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
