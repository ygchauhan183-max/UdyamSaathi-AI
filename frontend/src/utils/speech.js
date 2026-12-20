export {
  prewarmTTSVoices,
  speakTextFast as speakText,
  stopSpeaking,
} from "./tts";

export function isSpeechRecognitionSupported() {
  return Boolean(
    typeof window !== "undefined" &&
      (window.SpeechRecognition || window.webkitSpeechRecognition)
  );
}

export function startVoiceRecognition({ lang, onResult, onError, onEnd }) {
  const Recognition =
    typeof window !== "undefined" &&
    (window.SpeechRecognition || window.webkitSpeechRecognition);

  if (!Recognition) {
    onError?.("unsupported");
    return null;
  }

  try {
    const recognition = new Recognition();
    recognition.lang = lang === "hi" ? "hi-IN" : "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      onResult?.(transcript);
    };

    recognition.onerror = (event) => {
      onError?.(event.error || "mic_error");
    };

    recognition.onend = () => {
      onEnd?.();
    };

    recognition.start();
    return recognition;
  } catch {
    onError?.("mic_unavailable");
    return null;
  }
}
