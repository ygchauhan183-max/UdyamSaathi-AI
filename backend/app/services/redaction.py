import re
from dataclasses import dataclass

# Matches 12-digit Aadhaar-like numbers with optional spaces or hyphens (not preceded/followed by digits)
AADHAAR_PATTERN = re.compile(r"(?<!\d)(?:\d{4}[\s-]?\d{4}[\s-]?\d{4})(?!\d)")

# Matches 10-character Indian PAN-like identifiers (5 letters, 4 digits, 1 letter)
PAN_PATTERN = re.compile(r"\b[A-Za-z]{5}\d{4}[A-Za-z]\b")

# Matches 13-19 digit debit/credit card numbers (groups separated by space or hyphen or contiguous)
CARD_PATTERN = re.compile(r"(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)")

# Matches OTP / PIN / UPI PIN / MPIN / CVV / passcode phrases with 4-6 digit codes
OTP_PIN_BEFORE = re.compile(
    r"\b(?:otp|upi\s*pin|mpin|pin|cvv|passcode|password)\s*(?:is|no|number|:|=|-)?\s*\d{4,6}\b",
    re.IGNORECASE,
)
OTP_PIN_AFTER = re.compile(
    r"\b\d{4,6}\s*(?:is\s+(?:my|the)\s+)?(?:otp|upi\s*pin|mpin|pin|cvv)\b",
    re.IGNORECASE,
)


@dataclass(frozen=True)
class RedactionResult:
    cleaned_text: str
    redacted: bool
    matched_categories: tuple[str, ...]
    warning_en: str | None
    warning_hi: str | None


def redact_sensitive_text(text: str) -> RedactionResult:
    if not text:
        return RedactionResult(
            cleaned_text=text,
            redacted=False,
            matched_categories=(),
            warning_en=None,
            warning_hi=None,
        )

    cleaned = text
    categories: list[str] = []

    if OTP_PIN_BEFORE.search(cleaned) or OTP_PIN_AFTER.search(cleaned):
        cleaned = OTP_PIN_BEFORE.sub("[REDACTED_OTP_PIN]", cleaned)
        cleaned = OTP_PIN_AFTER.sub("[REDACTED_OTP_PIN]", cleaned)
        categories.append("otp_or_pin")

    if CARD_PATTERN.search(cleaned):
        # Verify matched span actually has >=13 digits (avoid false positives on short numbers)
        def _replace_card(match: re.Match[str]) -> str:
            digits_only = re.sub(r"\D", "", match.group(0))
            if 13 <= len(digits_only) <= 19:
                return "[REDACTED]"
            return match.group(0)

        new_cleaned = CARD_PATTERN.sub(_replace_card, cleaned)
        if new_cleaned != cleaned:
            cleaned = new_cleaned
            categories.append("card_number")

    if AADHAAR_PATTERN.search(cleaned):
        cleaned = AADHAAR_PATTERN.sub("[REDACTED]", cleaned)
        categories.append("aadhaar_like")

    if PAN_PATTERN.search(cleaned):
        cleaned = PAN_PATTERN.sub("[REDACTED]", cleaned)
        categories.append("pan_like")

    redacted = len(categories) > 0
    if redacted:
        warning_en = (
            "Safety notice: Sensitive ID, card, or OTP/PIN-like details were masked ([REDACTED]). "
            "Never share Aadhaar, PAN, bank passwords, UPI PINs, or OTPs here."
        )
        warning_hi = (
            "सुरक्षा सूचना: संवेदनशील आईडी, कार्ड या OTP/PIN जैसी जानकारी को छिपा दिया गया है ([REDACTED])। "
            "कृपया यहाँ आधार, पैन, बैंक पासवर्ड, UPI पिन या OTP कभी न लिखें।"
        )
    else:
        warning_en = None
        warning_hi = None

    return RedactionResult(
        cleaned_text=cleaned,
        redacted=redacted,
        matched_categories=tuple(categories),
        warning_en=warning_en,
        warning_hi=warning_hi,
    )
