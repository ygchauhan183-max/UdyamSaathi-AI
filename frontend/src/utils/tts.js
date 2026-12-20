let cachedVoices = [];
let voicesWarmed = false;
let activeSessionId = 0;
let activeCancelTimer = null;
let listeners = new Set();
let currentState = { id: null, status: "idle" }; // status: idle | starting | speaking

function emitState(nextState) {
  currentState = nextState;
  listeners.forEach((cb) => {
    try {
      cb(currentState);
    } catch {
      // Ignore subscriber errors
    }
  });
}

export function subscribeTTS(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getTTSState() {
  return currentState;
}

export function prewarmTTSVoices() {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  try {
    const load = () => {
      const list = window.speechSynthesis.getVoices() || [];
      if (list.length > 0) {
        cachedVoices = list;
      }
      return cachedVoices;
    };
    load();
    if (!voicesWarmed) {
      voicesWarmed = true;
      if (typeof window.speechSynthesis.addEventListener === "function") {
        window.speechSynthesis.addEventListener("voiceschanged", load);
      } else {
        window.speechSynthesis.onvoiceschanged = load;
      }
    }
    return cachedVoices;
  } catch {
    return [];
  }
}

export function pickBestVoice(lang = "en") {
  const voices = cachedVoices.length > 0 ? cachedVoices : prewarmTTSVoices();
  if (!voices.length) return null;

  const isHi = lang === "hi";
  const exactPrefix = isHi ? "hi-in" : "en-in";
  const langPrefix = isHi ? "hi" : "en";

  const norm = (v) => String(v.lang || "").toLowerCase();

  // 1. Prefer local/on-device exact locale (fastest on Android Chrome & Desktop)
  const localExact = voices.find((v) => v.localService === true && norm(v).startsWith(exactPrefix));
  if (localExact) return localExact;

  // 2. Local/on-device base language
  const localBase = voices.find((v) => v.localService === true && norm(v).startsWith(langPrefix));
  if (localBase) return localBase;

  // 3. Any exact locale
  const anyExact = voices.find((v) => norm(v).startsWith(exactPrefix));
  if (anyExact) return anyExact;

  // 4. Any base language
  const anyBase = voices.find((v) => norm(v).startsWith(langPrefix));
  if (anyBase) return anyBase;

  return null;
}

export function sanitizeTextForSpeech(rawText, lang = "en") {
  if (!rawText) return "";
  let text = String(rawText);

  // Drop URLs so TTS never spells out "h-t-t-p-s colon slash slash..."
  text = text.replace(/https?:\/\/\S+/gi, " ");
  text = text.replace(/www\.\S+/gi, " ");

  // Convert bracketed tags into clean spoken phrases or drop noisy markers
  text = text.replace(/\[\s*unverified\s*\/\s*estimate\s*\]/gi, lang === "hi" ? "अनुमानित सुझाव" : "unverified estimate");
  text = text.replace(/\[\s*unverified\s+guidance\s*\]/gi, lang === "hi" ? "अनुमानित सलाह" : "unverified guidance");
  text = text.replace(/\[\s*redacted(?:_otp_pin)?\s*\]/gi, lang === "hi" ? "छिपाई गई जानकारी" : "redacted");
  text = text.replace(/\[([^\]]{0,40})\]/g, "$1");

  // Strip Markdown formatting & decorative symbols/emojis
  text = text.replace(/```[\s\S]*?```/g, " ");
  text = text.replace(/[*#_`~>]+/g, " ");
  text = text.replace(/[•·|🤖⚠️✨📦📍✅🙏🔊🎤]/g, " ");
  text = text.replace(/\s+/g, " ").trim();
  return text;
}

export function splitIntoSpeechChunks(text, maxLen = 140) {
  if (!text) return [];
  const rawParts = text.match(/[^.!?।\n]+[.!?।]?/g) || [text];
  const chunks = [];

  for (const part of rawParts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed.length <= maxLen) {
      chunks.push(trimmed);
      continue;
    }
    // Further split long sentences at commas / spaces
    let remaining = trimmed;
    while (remaining.length > maxLen) {
      let splitIdx = remaining.lastIndexOf(",", maxLen);
      if (splitIdx < 40) splitIdx = remaining.lastIndexOf(" ", maxLen);
      if (splitIdx < 20) splitIdx = maxLen;
      chunks.push(remaining.slice(0, splitIdx).trim());
      remaining = remaining.slice(splitIdx + (remaining[splitIdx] === "," || remaining[splitIdx] === " " ? 1 : 0)).trim();
    }
    if (remaining) chunks.push(remaining);
  }

  return chunks.filter(Boolean);
}

export function stopSpeaking() {
  activeSessionId += 1;
  if (activeCancelTimer) {
    clearTimeout(activeCancelTimer);
    activeCancelTimer = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
  }
  emitState({ id: null, status: "idle" });
}

export function speakTextFast(rawText, lang = "en", buttonId = "global") {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    return false;
  }

  const cleaned = sanitizeTextForSpeech(rawText, lang);
  if (!cleaned) return false;

  const chunks = splitIntoSpeechChunks(cleaned, 140);
  if (!chunks.length) return false;

  // Toggle off if the same button is already speaking/starting
  if (currentState.id === buttonId && currentState.status !== "idle") {
    stopSpeaking();
    return false;
  }

  const synth = window.speechSynthesis;
  const sessionId = activeSessionId + 1;
  activeSessionId = sessionId;

  if (activeCancelTimer) {
    clearTimeout(activeCancelTimer);
    activeCancelTimer = null;
  }

  // Instant visual feedback before browser speech engine emits onstart
  emitState({ id: buttonId, status: "starting" });

  const startQueue = () => {
    if (sessionId !== activeSessionId) return;
    const voice = pickBestVoice(lang);
    const targetLang = voice?.lang || (lang === "hi" ? "hi-IN" : "en-IN");

    let index = 0;
    const speakNext = () => {
      if (sessionId !== activeSessionId) return;
      if (index >= chunks.length) {
        emitState({ id: null, status: "idle" });
        return;
      }

      const chunk = chunks[index];
      index += 1;

      const utterance = new SpeechSynthesisUtterance(chunk);
      utterance.lang = targetLang;
      if (voice) utterance.voice = voice;
      utterance.rate = lang === "hi" ? 0.96 : 1.0;

      utterance.onstart = () => {
        if (sessionId === activeSessionId) {
          emitState({ id: buttonId, status: "speaking" });
        }
      };

      utterance.onend = () => {
        if (sessionId === activeSessionId) {
          speakNext();
        }
      };

      utterance.onerror = () => {
        if (sessionId === activeSessionId) {
          emitState({ id: null, status: "idle" });
        }
      };

      try {
        synth.speak(utterance);
      } catch {
        if (sessionId === activeSessionId) {
          emitState({ id: null, status: "idle" });
        }
      }
    };

    speakNext();
  };

  try {
    const needsCancel = synth.speaking || synth.pending;
    if (needsCancel) {
      synth.cancel();
      // Minimal safe defer so Chrome drops the previous utterance before queueing the new one
      activeCancelTimer = setTimeout(startQueue, 40);
    } else {
      startQueue();
    }
    return true;
  } catch {
    emitState({ id: null, status: "idle" });
    return false;
  }
}

export function isTextScriptMismatched(text, lang) {
  if (!text || text.trim().length < 15) return false;
  const devanagariMatches = text.match(/[\u0900-\u097F]/g) || [];
  const latinMatches = text.match(/[A-Za-z]/g) || [];
  const totalLetters = devanagariMatches.length + latinMatches.length;
  if (totalLetters < 10) return false;

  const devRatio = devanagariMatches.length / totalLetters;
  if (lang === "en" && devRatio > 0.35) return true;
  if (lang === "hi" && devRatio < 0.25) return true;
  return false;
}
