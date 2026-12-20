const EMAIL_REGEX =
  /^[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z]{2,24}$/;

const DOMAIN_TYPOS = {
  "gmial.com": "gmail.com",
  "gmal.com": "gmail.com",
  "gmai.com": "gmail.com",
  "gmali.com": "gmail.com",
  "gmaill.com": "gmail.com",
  "gamil.com": "gmail.com",
  "gnail.com": "gmail.com",
  "gmail.con": "gmail.com",
  "gmail.co": "gmail.com",
  "gmail.cm": "gmail.com",
  "gmail.om": "gmail.com",
  "gmail.in": "gmail.com",
  "yaho.com": "yahoo.com",
  "yahooo.com": "yahoo.com",
  "yhoo.com": "yahoo.com",
  "yahoo.con": "yahoo.com",
  "outlok.com": "outlook.com",
  "outllok.com": "outlook.com",
  "outlook.con": "outlook.com",
  "hotmal.com": "hotmail.com",
  "hotmai.com": "hotmail.com",
  "hotmial.com": "hotmail.com",
  "hotmail.con": "hotmail.com",
  "rediffmal.com": "rediffmail.com",
  "redifmail.com": "rediffmail.com",
  "iclod.com": "icloud.com",
  "icoud.com": "icloud.com",
};

const BLOCKED_DOMAINS = new Set([
  "test.com",
  "test.org",
  "test.net",
  "example.com",
  "example.org",
  "example.net",
  "fake.com",
  "dummy.com",
  "sample.com",
  "localhost",
  "local.test",
  "invalid",
  "mailinator.com",
  "tempmail.com",
  "temp-mail.org",
  "10minutemail.com",
  "guerrillamail.com",
  "guerrillamail.net",
  "yopmail.com",
  "yopmail.net",
  "throwawaymail.com",
  "trashmail.com",
  "sharklasers.com",
  "dispostable.com",
  "getnada.com",
  "maildrop.cc",
  "fakeinbox.com",
  "mintemail.com",
]);

export function validateEmailClient(rawEmail, lang = "en") {
  const isHi = lang === "hi";
  const cleaned = String(rawEmail || "").trim().toLowerCase();

  if (!cleaned) {
    return {
      valid: false,
      normalized: "",
      message: isHi ? "ईमेल पता आवश्यक है।" : "Email address is required.",
      suggestion: null,
    };
  }

  if (cleaned.length > 180 || /\s/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      message: isHi
        ? "ईमेल में स्पेस नहीं होना चाहिए और लंबाई 180 अक्षरों से कम हो।"
        : "Email cannot contain spaces or exceed 180 characters.",
      suggestion: null,
    };
  }

  if (cleaned.includes("..") || (cleaned.match(/@/g) || []).length !== 1) {
    return {
      valid: false,
      normalized: cleaned,
      message: isHi
        ? "कृपया सही ईमेल लिखें जिसमें एक '@' हो और लगातार दो बिंदु (..) न हों।"
        : "Enter a valid email address with one '@' and no double dots.",
      suggestion: null,
    };
  }

  const [local, domain] = cleaned.split("@");
  if (!local || !domain || !domain.includes(".") || domain.startsWith(".") || domain.endsWith(".")) {
    return {
      valid: false,
      normalized: cleaned,
      message: isHi
        ? "कृपया पूरा ईमेल और सही डोमेन लिखें (जैसे: name@gmail.com)।"
        : "Enter a complete email address with a valid domain (e.g., name@gmail.com).",
      suggestion: null,
    };
  }

  if (!EMAIL_REGEX.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      message: isHi
        ? "ईमेल का फॉर्मेट गलत है। कृपया सही ईमेल पता दर्ज करें।"
        : "That email format looks invalid. Please check your spelling.",
      suggestion: null,
    };
  }

  if (DOMAIN_TYPOS[domain]) {
    const suggestedDomain = DOMAIN_TYPOS[domain];
    return {
      valid: false,
      normalized: cleaned,
      message: isHi
        ? `क्या आपका मतलब @${suggestedDomain} था? कृपया ईमेल की स्पेलिंग जांचें।`
        : `Did you mean @${suggestedDomain}? Please check your email spelling.`,
      suggestion: `${local}@${suggestedDomain}`,
    };
  }

  const isBlocked =
    BLOCKED_DOMAINS.has(domain) ||
    Array.from(BLOCKED_DOMAINS).some((blocked) => domain.endsWith(`.${blocked}`));
  if (isBlocked) {
    return {
      valid: false,
      normalized: cleaned,
      message: isHi
        ? "अस्थायी या नकली ईमेल डोमेन मान्य नहीं हैं। कृपया अपना असली ईमेल पता लिखें।"
        : "Temporary, fake, or placeholder email domains are not allowed. Please use a real email address.",
      suggestion: null,
    };
  }

  return { valid: true, normalized: cleaned, message: "", suggestion: null };
}
