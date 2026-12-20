import { Loader2, Volume2, VolumeX } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { getTTSState, speakTextFast, stopSpeaking, subscribeTTS } from "../utils/tts";

export default function ReadAloudButton({
  text,
  lang = "en",
  label,
  stopLabel,
  startingLabel,
  disabled = false,
  compact = false,
}) {
  const btnId = useId();
  const [ttsState, setTtsState] = useState(getTTSState);

  useEffect(() => subscribeTTS(setTtsState), []);

  const isEmpty = !text || !String(text).trim();
  const isDisabled = disabled || isEmpty;
  const isMine = ttsState.id === btnId && ttsState.status !== "idle";
  const isStarting = isMine && ttsState.status === "starting";
  const isSpeaking = isMine && ttsState.status === "speaking";

  const listenText = label || (lang === "hi" ? "सुनें" : "Listen");
  const stopText = stopLabel || (lang === "hi" ? "रोकें" : "Stop");
  const startingText = startingLabel || (lang === "hi" ? "शुरू हो रहा है..." : "Starting...");

  const displayLabel = isStarting ? startingText : isSpeaking ? stopText : listenText;

  const handleToggle = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (isDisabled) return;
    if (isMine) {
      stopSpeaking();
      return;
    }
    speakTextFast(text, lang, btnId);
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={isDisabled}
      aria-label={displayLabel}
      aria-pressed={isMine}
      className={`inline-flex items-center gap-1 rounded-full border transition shrink-0 ${
        compact ? "px-2 py-1 text-[11px]" : "px-2.5 py-1 text-xs"
      } font-semibold ${
        isDisabled
          ? "border-surface-border bg-surface-bg text-surface-muted/60 cursor-not-allowed"
          : isMine
          ? "border-espresso bg-espresso text-espresso-cream active:scale-95"
          : "border-primary-border bg-primary-soft text-espresso hover:bg-primary/40 active:scale-95"
      }`}
    >
      {isStarting ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-primary-dot" />
      ) : isSpeaking ? (
        <VolumeX className="w-3.5 h-3.5 text-primary-dot" />
      ) : (
        <Volume2 className={`w-3.5 h-3.5 ${isDisabled ? "text-surface-muted/50" : "text-accent-dark"}`} />
      )}
      <span>{displayLabel}</span>
    </button>
  );
}
