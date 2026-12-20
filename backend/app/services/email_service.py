import hashlib
import hmac
import html
import logging
import re
import secrets
import smtplib
import ssl
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from flask import current_app

try:
    import dns.exception
    import dns.resolver
except ImportError:  # pragma: no cover
    dns = None

logger = logging.getLogger(__name__)

EMAIL_REGEX = re.compile(
    r"^[A-Za-z0-9](?:[A-Za-z0-9._%+-]{0,62}[A-Za-z0-9])?@"
    r"(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+"
    r"[A-Za-z]{2,24}$"
)

DOMAIN_TYPOS: dict[str, str] = {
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
}

BLOCKED_DOMAINS: set[str] = {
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
}


@dataclass(frozen=True)
class EmailValidationResult:
    valid: bool
    normalized_email: str
    error_code: str | None = None
    error_en: str | None = None
    error_hi: str | None = None
    suggestion: str | None = None
    mx_checked: bool = False


def _has_valid_mx(domain: str, timeout: float = 2.5) -> tuple[bool, bool]:
    """
    Returns (is_deliverable, was_checked).
    Fails open (True, False) ONLY when DNS itself is unavailable/timed out.
    Rejects NXDOMAIN or domains with no MX and no A record.
    """
    if dns is None:
        return True, False

    resolver = dns.resolver.Resolver()
    resolver.timeout = timeout
    resolver.lifetime = timeout

    try:
        answers = resolver.resolve(domain, "MX")
        return len(answers) > 0, True
    except dns.resolver.NXDOMAIN:
        return False, True
    except (dns.resolver.NoAnswer, dns.resolver.EmptyLabel):
        try:
            a_answers = resolver.resolve(domain, "A")
            return len(a_answers) > 0, True
        except (dns.resolver.NXDOMAIN, dns.resolver.NoAnswer):
            return False, True
        except (dns.exception.Timeout, dns.resolver.NoNameservers, OSError):
            return True, False
    except (dns.exception.Timeout, dns.resolver.NoNameservers, OSError) as exc:
        logger.warning("DNS MX check unavailable; failing open: %s", exc.__class__.__name__)
        return True, False


def validate_email_address(raw_email: str, *, check_mx: bool = True) -> EmailValidationResult:
    if not isinstance(raw_email, str):
        return EmailValidationResult(
            valid=False,
            normalized_email="",
            error_code="invalid_syntax",
            error_en="Please enter a valid email address (e.g., name@gmail.com).",
            error_hi="कृपया सही ईमेल पता लिखें (जैसे: name@gmail.com)।",
        )

    cleaned = raw_email.strip().lower()
    if not cleaned:
        return EmailValidationResult(
            valid=False,
            normalized_email="",
            error_code="required",
            error_en="Email address is required.",
            error_hi="ईमेल पता आवश्यक है।",
        )

    if len(cleaned) > 180 or " " in cleaned or "\t" in cleaned or "\n" in cleaned:
        return EmailValidationResult(
            valid=False,
            normalized_email=cleaned,
            error_code="invalid_syntax",
            error_en="Email cannot contain spaces or exceed 180 characters.",
            error_hi="ईमेल में स्पेस नहीं होना चाहिए और लंबाई 180 अक्षरों से कम हो।",
        )

    if ".." in cleaned or cleaned.count("@") != 1:
        return EmailValidationResult(
            valid=False,
            normalized_email=cleaned,
            error_code="invalid_syntax",
            error_en="Enter a valid email address with one '@' and no double dots.",
            error_hi="कृपया सही ईमेल लिखें जिसमें एक '@' हो और लगातार दो बिंदु (..) न हों।",
        )

    local, domain = cleaned.split("@", 1)
    if not local or not domain or "." not in domain or domain.startswith(".") or domain.endswith("."):
        return EmailValidationResult(
            valid=False,
            normalized_email=cleaned,
            error_code="invalid_syntax",
            error_en="Enter a complete email address with a valid domain (e.g., name@gmail.com).",
            error_hi="कृपया पूरा ईमेल और सही डोमेन लिखें (जैसे: name@gmail.com)।",
        )

    if not EMAIL_REGEX.match(cleaned):
        return EmailValidationResult(
            valid=False,
            normalized_email=cleaned,
            error_code="invalid_syntax",
            error_en="That email format looks invalid. Use only letters, numbers, '.', '_', '%', '+', or '-'.",
            error_hi="ईमेल का फॉर्मेट गलत है। कृपया सही ईमेल पता दर्ज करें।",
        )

    if domain in DOMAIN_TYPOS:
        suggested_domain = DOMAIN_TYPOS[domain]
        suggested_email = f"{local}@{suggested_domain}"
        return EmailValidationResult(
            valid=False,
            normalized_email=cleaned,
            error_code="domain_typo",
            suggestion=suggested_email,
            error_en=f"Did you mean @{suggested_domain}? Please check your email spelling.",
            error_hi=f"क्या आपका मतलब @{suggested_domain} था? कृपया ईमेल की स्पेलिंग जांचें।",
        )

    if domain in BLOCKED_DOMAINS or any(domain.endswith(f".{blocked}") for blocked in BLOCKED_DOMAINS):
        return EmailValidationResult(
            valid=False,
            normalized_email=cleaned,
            error_code="disposable_domain",
            error_en="Temporary, fake, or placeholder email domains are not allowed. Please use a real email address.",
            error_hi="अस्थायी या नकली ईमेल डोमेन मान्य नहीं हैं। कृपया अपना असली ईमेल पता लिखें।",
        )

    if check_mx:
        deliverable, was_checked = _has_valid_mx(domain)
        if not deliverable:
            return EmailValidationResult(
                valid=False,
                normalized_email=cleaned,
                error_code="domain_not_found",
                error_en=f"The email domain '@{domain}' does not appear to accept emails. Please check the address.",
                error_hi=f"डोमेन '@{domain}' मौजूद नहीं है या ईमेल स्वीकार नहीं करता। कृपया ईमेल जांचें।",
                mx_checked=was_checked,
            )
        return EmailValidationResult(valid=True, normalized_email=cleaned, mx_checked=was_checked)

    return EmailValidationResult(valid=True, normalized_email=cleaned, mx_checked=False)


def _get_hmac_key() -> bytes:
    secret = str(current_app.config.get("SECRET_KEY") or "").encode("utf-8")
    return secret if secret else b"fallback-dev-key"


def hash_verification_token(raw_token: str) -> str:
    """Compute HMAC-SHA256 hash of a verification token keyed with SECRET_KEY."""
    return hmac.new(_get_hmac_key(), raw_token.encode("utf-8"), hashlib.sha256).hexdigest()


def verify_token_hash(raw_token: str, stored_hash: str | None) -> bool:
    """Constant-time token hash comparison."""
    if not raw_token or not stored_hash:
        return False
    candidate = hash_verification_token(raw_token)
    return hmac.compare_digest(candidate, stored_hash)


def generate_verification_token(expiry_hours: int = 24) -> tuple[str, str, datetime]:
    raw_token = secrets.token_urlsafe(32)
    token_hash = hash_verification_token(raw_token)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=expiry_hours)
    return raw_token, token_hash, expires_at


def _clean_smtp_pass(raw_pass: str) -> str:
    # Gmail App Passwords are often copied with spaces; strip whitespace safely without logging.
    return re.sub(r"\s+", "", raw_pass or "")


def is_smtp_configured() -> bool:
    host = current_app.config.get("SMTP_HOST", "").strip()
    user = current_app.config.get("SMTP_USER", "").strip()
    password = _clean_smtp_pass(current_app.config.get("SMTP_PASS", ""))
    return bool(host and user and password)


def build_verification_url(raw_token: str) -> str:
    # Strictly use APP_BASE_URL from .env — never trust incoming Host headers.
    base_url = (current_app.config.get("APP_BASE_URL") or "http://localhost:5173").strip().rstrip("/")
    return f"{base_url}/verify-email?token={raw_token}"


def _build_verification_email_bodies(display_name: str, verify_url: str) -> tuple[str, str]:
    safe_name = html.escape(display_name or "Founder")
    safe_url = html.escape(verify_url, quote=True)

    plain = (
        f"Namaste {display_name or 'Founder'},\n\n"
        "Please verify your email address for UdyamSaathi AI by opening the link below:\n"
        f"{verify_url}\n\n"
        "This link expires in 24 hours and can only be used once.\n\n"
        "---\n"
        f"नमस्ते {display_name or 'उद्यमी'},\n\n"
        "कृपया नीचे दिए गए लिंक पर क्लिक करके अपने उद्यमसाथी AI अकाउंट का ईमेल सत्यापित करें:\n"
        f"{verify_url}\n\n"
        "यह लिंक 24 घंटे में समाप्त हो जाएगा और केवल एक बार उपयोग किया जा सकता है।\n\n"
        "Safety Note / सुरक्षा सूचना: This is strictly an account email verification link. "
        "We never ask for OTPs, Aadhaar, PAN, or bank/UPI passwords.\n"
    )

    html_body = f"""<!doctype html>
<html lang="en">
  <body style="margin:0;padding:0;background-color:#FFFDF5;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1C1917;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#FFFDF5;padding:24px 12px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background-color:#FFFFFF;border:1px solid #FDE68A;border-radius:16px;overflow:hidden;">
            <tr>
              <td style="background-color:#1F1A14;padding:18px 24px;">
                <p style="margin:0;font-size:18px;font-weight:700;color:#FEFCE8;">UdyamSaathi AI</p>
                <p style="margin:4px 0 0;font-size:12px;color:#FDE68A;">Your Always-On AI Co-Founder &bull; उद्यमसाथी AI</p>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;">
                <p style="margin:0 0 12px;font-size:15px;font-weight:700;color:#1C1917;">Namaste {safe_name},</p>
                <p style="margin:0 0 12px;font-size:13.5px;line-height:1.55;color:#1C1917;">
                  Please click the button below to confirm your email address for your UdyamSaathi AI account. This link expires in 24 hours and can be used once.
                </p>
                <p style="margin:0 0 18px;font-size:13.5px;line-height:1.55;color:#57534E;">
                  कृपया नीचे दिए गए बटन पर क्लिक करके अपने उद्यमसाथी AI अकाउंट का ईमेल सत्यापित करें। यह लिंक 24 घंटे के लिए मान्य है।
                </p>
                <p style="margin:0 0 20px;text-align:center;">
                  <a href="{safe_url}" style="display:inline-block;background-color:#EAB308;color:#1C1917;text-decoration:none;font-weight:700;font-size:14px;padding:12px 24px;border-radius:12px;">
                    Verify Email &bull; ईमेल सत्यापित करें
                  </a>
                </p>
                <p style="margin:0 0 16px;font-size:11.5px;color:#57534E;word-break:break-all;">
                  Or copy this link: <a href="{safe_url}" style="color:#B45309;">{safe_url}</a>
                </p>
                <div style="background-color:#FEF9C3;border:1px solid #FDE68A;border-radius:10px;padding:10px 12px;font-size:11.5px;line-height:1.45;color:#1C1917;">
                  <strong>Safety Note:</strong> This is strictly an account email verification link. UdyamSaathi AI never asks for OTPs, Aadhaar, PAN, or bank/UPI passwords.<br/>
                  <strong>सुरक्षा सूचना:</strong> यह केवल ईमेल सत्यापन लिंक है। कभी भी OTP, आधार, पैन या बैंक/UPI पासवर्ड साझा न करें।
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>"""
    return plain, html_body


def send_verification_email(to_email: str, display_name: str, raw_token: str, lang: str = "en") -> dict:
    """
    Sends a real bilingual HTML + plain-text verification email when SMTP is configured.
    Never logs or returns SMTP credentials or raw tokens.
    Returns: {"status": "sent" | "not_configured" | "failed", "sent": bool, "reason": str | None}
    """
    if not is_smtp_configured():
        return {"status": "not_configured", "sent": False, "reason": "smtp_not_configured"}

    host = current_app.config["SMTP_HOST"].strip()
    port = int(current_app.config.get("SMTP_PORT", 587) or 587)
    user = current_app.config["SMTP_USER"].strip()
    password = _clean_smtp_pass(current_app.config.get("SMTP_PASS", ""))
    sender = (current_app.config.get("SMTP_FROM") or user).strip()
    verify_url = build_verification_url(raw_token)

    plain_body, html_body = _build_verification_email_bodies(display_name, verify_url)

    msg = EmailMessage()
    msg["From"] = sender
    msg["To"] = to_email
    msg["Subject"] = (
        "UdyamSaathi AI — Verify your email • अपना ईमेल सत्यापित करें"
    )
    msg.set_content(plain_body)
    msg.add_alternative(html_body, subtype="html")

    ssl_context = ssl.create_default_context()

    try:
        if port == 465:
            with smtplib.SMTP_SSL(host, port, timeout=10, context=ssl_context) as server:
                server.login(user, password)
                server.send_message(msg)
        else:
            with smtplib.SMTP(host, port, timeout=10) as server:
                server.ehlo()
                server.starttls(context=ssl_context)
                server.ehlo()
                server.login(user, password)
                server.send_message(msg)
        return {"status": "sent", "sent": True, "reason": None}
    except Exception as exc:  # pragma: no cover
        logger.warning("SMTP verification email failed: %s", exc.__class__.__name__)
        return {"status": "failed", "sent": False, "reason": exc.__class__.__name__}
