import json
import logging
from flask import current_app
from .bilingual_defaults import DEFAULT_ACTION_CHECKLIST, clean_ai_draft_text

try:
    from google import genai
    from google.genai import types as genai_types
except ImportError:  # pragma: no cover
    genai = None
    genai_types = None

logger = logging.getLogger(__name__)

SYSTEM_GUARDRAIL_PROMPT = """You are UdyamSaathi AI, a supportive, practical, honest AI co-founder for first-time entrepreneurs, women founders, and micro-business owners in small-town India.

STRICT BOUNDARIES & GUARDRAILS:
1. Language: Respond in simple, warm, everyday {lang_name}. Keep sentences short and mobile-friendly.
2. Conversation style: Ask at most 1–2 short clarifying questions instead of writing overwhelming walls of text.
3. Honest limits: You NEVER replace capital, mentors, CAs, banks, or official government authorities. You NEVER guarantee scheme eligibility, loans, grants, or approvals.
4. No invented facts: NEVER invent government scheme deadlines, interest rates, subsidy amounts, approval odds, or phone numbers. If unsure, explicitly mark the point as [Unverified / Estimate] and advise checking the official portal or local CSC/bank.
5. No financial math in prose: NEVER calculate profit margins, unit costs, break-even numbers, or ledger totals in your text. Tell the user to enter their exact numbers in the Plan tab's deterministic Calculator (or Run tab Ledger) for exact math.
6. Privacy safety: NEVER ask for Aadhaar numbers, PAN numbers, bank account numbers, UPI PINs, OTPs, or government portal passwords.
"""


def _is_gemini_configured() -> bool:
    key = current_app.config.get("GEMINI_API_KEY", "").strip()
    return bool(key and genai is not None)


def _call_gemini(prompt: str, lang: str) -> tuple[str, bool, str]:
    """
    Returns (text, uncertainty_flag, ai_mode).
    ai_mode is 'gemini' or 'demo_fallback'.
    """
    lang_name = "Hindi (Devanagari, simple conversational Hinglish-friendly Hindi)" if lang == "hi" else "English (simple Indian English)"
    system_instruction = SYSTEM_GUARDRAIL_PROMPT.format(lang_name=lang_name)

    if not _is_gemini_configured():
        return "", True, "demo_fallback"

    try:
        client = genai.Client(api_key=current_app.config["GEMINI_API_KEY"])
        model = current_app.config.get("GEMINI_MODEL", "gemini-3.5-flash-lite")
        response = client.models.generate_content(
            model=model,
            contents=prompt,
            config=genai_types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.4,
                max_output_tokens=600,
            ),
        )
        text = (response.text or "").strip()
        if not text:
            return "", True, "demo_fallback"
        lowered = text.lower()
        uncertain = any(
            token in lowered
            for token in ["unverified", "estimate", "assumption", "verify", "सत्यापित", "अनुमान"]
        )
        return text, uncertain, "gemini"
    except Exception as exc:  # pragma: no cover - network/SDK failure falls back safely
        logger.warning("Gemini API call failed; falling back to demo mode: %s", exc.__class__.__name__)
        return "", True, "demo_fallback"


def get_ai_status() -> dict:
    configured = _is_gemini_configured()
    return {
        "ai_mode": "gemini" if configured else "demo_fallback",
        "gemini_configured": configured,
        "model": current_app.config.get("GEMINI_MODEL", "gemini-3.5-flash-lite") if configured else None,
    }


def generate_saathi_reply(user_message: str, profile: dict, history: list[dict], lang: str) -> dict:
    business = profile.get("business_name") or ("आपका व्यवसाय" if lang == "hi" else "your business")
    city = profile.get("state_city") or ("आपका शहर/कस्बा" if lang == "hi" else "your town")
    budget = profile.get("budget_inr") or 0
    customers = profile.get("target_customers") or ""

    history_lines = "\n".join(
        f"{m['role'].upper()}: {m['content_text']}" for m in history[-6:]
    )
    prompt = (
        f"Founder Profile: business={business}, location={city}, category={profile.get('category')}, "
        f"budget_inr={budget}, skills={profile.get('skills_summary')}, customers={customers}, stage={profile.get('stage')}.\n"
        f"Recent messages:\n{history_lines}\n\n"
        f"User says: {user_message}\n\n"
        "Give practical, encouraging next steps (max 4 short bullet points or 3 short sentences) and end with 1-2 brief questions."
    )

    text, uncertain, mode = _call_gemini(prompt, lang)
    if mode == "gemini":
        return {"text": text, "uncertainty_flag": uncertain, "ai_mode": "gemini"}

    # Demo AI Fallback Mode (clearly labeled, helpful, strictly follows guardrails)
    if lang == "hi":
        demo_text = (
            f"🤖 [डेमो AI मोड] '{business}' ({city}) के लिए अच्छा विचार है!\n"
            "• अगला छोटा कदम: पहले 5 आस-पास के संभावित ग्राहकों से बात करें (Validate टैब में 5 सवाल तैयार हैं)।\n"
            "• लागत और मार्जिन के लिए कृपया Plan टैब के कैलकुलेटर में अपने सटीक आंकड़े डालें—मैं अंदाजे से गणित नहीं करूंगा।\n"
            "• नोट: कोई भी योजना या नियम [असत्यापित सुझाव] है; आधिकारिक पोर्टल या CSC पर जरूर जांचें।\n\n"
            "सवाल: आपके पहले 10 ग्राहक कौन होंगे, और वे अभी यह सामान/सेवा कहाँ से ले रहे हैं?"
        )
    else:
        demo_text = (
            f"🤖 [Demo AI Mode] Great start for '{business}' in {city}!\n"
            "• Next small step: Talk to 5 nearby potential customers first using the 5-question checklist in the Validate tab.\n"
            "• For exact unit cost, profit margin, and break-even numbers, use the deterministic Calculator in the Plan tab (I never guess financial math).\n"
            "• Note: Ideas shared here are [Unverified Guidance] until you test with real customers or verify on official portals.\n\n"
            "Quick question: Who are your first 10 likely customers, and where do they buy this today?"
        )
    return {"text": demo_text, "uncertainty_flag": True, "ai_mode": "demo_fallback"}


def generate_validation_suggestions(profile: dict, lang: str) -> dict:
    business = profile.get("business_name") or ("Micro Business" if lang == "en" else "सूक्ष्म व्यवसाय")
    city = profile.get("state_city") or ("Local Town" if lang == "en" else "स्थानीय कस्बा")

    prompt = (
        f"Suggest 3 very low-cost (under ₹500 or free) real-world market test ideas and 2 competitor checks "
        f"for '{business}' in {city} (target customers: {profile.get('target_customers')}). "
        "Label them clearly as suggestions to verify."
    )
    text, uncertain, mode = _call_gemini(prompt, lang)
    if mode == "gemini":
        return {"text": text, "uncertainty_flag": uncertain, "ai_mode": "gemini"}

    if lang == "hi":
        demo_text = (
            f"🤖 [डेमो AI मोड — असत्यापित सुझाव] '{business}' के लिए कम लागत वाले मार्केट टेस्ट:\n"
            "1. छोटा सैंपल टेस्ट: बड़ा स्टॉक खरीदने से पहले 5–10 लोगों को सैंपल या प्री-ऑर्डर दें।\n"
            "2. स्थानीय व्हाट्सएप ग्रुप / पड़ोस टेस्ट: बिना दुकान किराए पर लिए अपने नेटवर्क से पहले 3 ऑर्डर लें।\n"
            "3. कीमत की जांच: आस-पास के 2 दुकानदारों की कीमत और क्वालिटी देखें ताकि आपकी कीमत सही रहे।"
        )
    else:
        demo_text = (
            f"🤖 [Demo AI Mode — Unverified Suggestions] Low-cost market tests for '{business}':\n"
            "1. Tiny batch pre-order: Offer 5–10 sample units or pre-orders before buying bulk stock.\n"
            "2. Local WhatsApp & neighborhood test: Try getting your first 3 paying orders without renting a shop yet.\n"
            "3. Local competitor check: Compare prices, packaging, and delivery speed of 2 nearby sellers."
        )
    return {"text": demo_text, "uncertainty_flag": True, "ai_mode": "demo_fallback"}


def generate_plan_draft(profile: dict, lang: str) -> dict:
    business = profile.get("business_name") or ("Micro Enterprise" if lang == "en" else "सूक्ष्म उद्यम")
    city = profile.get("state_city") or ("Small Town India" if lang == "en" else "भारत")
    customers = profile.get("target_customers") or (
        "Local households and nearby shops" if lang == "en" else "स्थानीय परिवार और दुकानें"
    )
    skills = profile.get("skills_summary") or (
        "Hands-on production and local trust" if lang == "en" else "स्थानीय नेटवर्क और कौशल"
    )
    lang_label = "simple Hindi (Devanagari only, no English sentences)" if lang == "hi" else "simple Indian English"

    prompt = (
        f"Return STRICT JSON ONLY (no markdown fences, no asterisks, no headings) with exactly these 3 string keys: "
        f'"summary_text", "pitch_text", "budget_notes".\n'
        f"Language: Write ALL values strictly in {lang_label}.\n"
        f"Business: {business}, Location: {city}, Skills: {skills}, Customers: {customers}, Budget INR: {profile.get('budget_inr') or 0}.\n"
        "Rules:\n"
        "- summary_text: 2-3 short plain sentences describing the business clearly.\n"
        "- pitch_text: 2 short spoken sentences introducing the business warmly.\n"
        "- budget_notes: 2 short practical reminders on starting lean (NO financial math or invented numbers).\n"
        "- Do NOT use *, **, #, bullet symbols, or [Unverified / Estimate] tags inside values."
    )
    text, _, mode = _call_gemini(prompt, lang)
    bilingual_checklist = [
        {
            "item_key": item["item_key"],
            "text": item["text_hi"] if lang == "hi" else item["text_en"],
            "text_en": item["text_en"],
            "text_hi": item["text_hi"],
            "done": False,
        }
        for item in DEFAULT_ACTION_CHECKLIST
    ]

    if mode == "gemini" and text:
        parsed = None
        try:
            raw_json = text.strip()
            if "{" in raw_json and "}" in raw_json:
                raw_json = raw_json[raw_json.find("{") : raw_json.rfind("}") + 1]
            parsed = json.loads(raw_json)
        except ValueError:
            parsed = None

        if isinstance(parsed, dict) and parsed.get("summary_text"):
            clean_summary, flag_s = clean_ai_draft_text(parsed.get("summary_text", ""), lang)
            clean_pitch, flag_p = clean_ai_draft_text(parsed.get("pitch_text", ""), lang)
            clean_budget, flag_b = clean_ai_draft_text(parsed.get("budget_notes", ""), lang)
            return {
                "summary_text": clean_summary,
                "pitch_text": clean_pitch or f"{business} ({city}) — {customers}",
                "budget_notes": clean_budget,
                "action_checklist": bilingual_checklist,
                "unverified_notice": True or flag_s or flag_p or flag_b,
                "language": lang,
                "ai_mode": "gemini",
            }

        clean_summary, _ = clean_ai_draft_text(text, lang)
        default_pitch = (
            f"नमस्ते, मैं {city} में {business} शुरू कर रहा/रही हूँ। हम {customers} के लिए भरोसेमंद और किफायती विकल्प देते हैं।"
            if lang == "hi"
            else f"Hello, I am building {business} in {city} to offer {customers} a dependable, affordable local option."
        )
        default_budget = (
            "पहले छोटे बैच से शुरुआत करें और अपना सटीक खर्च ऊपर कैलकुलेटर में जोड़ें।"
            if lang == "hi"
            else "Start with a small test batch and enter your exact costs in the Calculator above."
        )
        return {
            "summary_text": clean_summary,
            "pitch_text": default_pitch,
            "budget_notes": default_budget,
            "action_checklist": bilingual_checklist,
            "unverified_notice": True,
            "language": lang,
            "ai_mode": "gemini",
        }

    if lang == "hi":
        return {
            "summary_text": (
                f"{business} ({city}) का उद्देश्य {customers} को भरोसेमंद और किफायती उत्पाद या सेवा देना है। "
                f"यह पहल आपके कौशल ({skills}) पर आधारित है और पहले छोटे स्तर से मांग परखने पर केंद्रित है।"
            ),
            "pitch_text": (
                f"नमस्ते, मैं {city} से {business} शुरू कर रही/रहा हूँ। हम {customers} के लिए रोजमर्रा की जरूरत का भरोसेमंद समाधान देते हैं।"
            ),
            "budget_notes": (
                "शुरुआत में बड़ा स्टॉक न खरीदें। सटीक प्रति यूनिट लागत और ब्रेक-ईवन निकालने के लिए ऊपर कैलकुलेटर में अपने असली खर्च भरें।"
            ),
            "action_checklist": bilingual_checklist,
            "unverified_notice": True,
            "language": "hi",
            "ai_mode": "demo_fallback",
        }

    return {
        "summary_text": (
            f"{business} in {city} serves {customers} with reliable, accessible local products or services. "
            f"Built on your strengths ({skills}), it starts lean with small test batches before scaling stock."
        ),
        "pitch_text": (
            f"Hello, I am building {business} in {city} to give {customers} a dependable, affordable option right in our neighborhood."
        ),
        "budget_notes": (
            "Avoid buying bulk stock early. Enter your real fixed and variable costs in the Calculator above for exact break-even math."
        ),
        "action_checklist": bilingual_checklist,
        "unverified_notice": True,
        "language": "en",
        "ai_mode": "demo_fallback",
    }


def generate_scheme_helper(scheme: dict, mode_type: str, user_question: str, profile: dict, lang: str) -> dict:
    title = scheme["title_hi"] if lang == "hi" else scheme["title_en"]
    business = profile.get("business_name") or ("My Micro Business" if lang == "en" else "मेरा सूक्ष्म व्यवसाय")
    city = profile.get("state_city") or ("My Town" if lang == "en" else "मेरा शहर")

    if mode_type == "draft_answer":
        prompt = (
            f"Help draft a short, honest application answer (NOT submitted automatically) for scheme '{title}'. "
            f"Business: {business}, Location: {city}, Customers: {profile.get('target_customers')}. "
            f"User question/field: {user_question}. Do NOT invent IDs, PAN, Aadhaar, or guarantees."
        )
    else:
        prompt = (
            f"Explain the scheme '{title}' in very simple terms for a first-time small-town founder. "
            f"Summary: {scheme['eligibility_summary_en']}. Question: {user_question}. "
            "Remind them to check the official source URL and that eligibility is never guaranteed."
        )

    text, _, ai_mode = _call_gemini(prompt, lang)
    if ai_mode == "gemini":
        return {"text": text, "ai_mode": "gemini", "uncertainty_flag": True}

    if lang == "hi":
        if mode_type == "draft_answer":
            demo = (
                f"🤖 [डेमो ड्राफ्ट — केवल आपके देखने के लिए]\n"
                f"योजना: {title}\n"
                f"व्यापार विवरण ड्राफ्ट: \"मेरा नाम/व्यवसाय {business} ({city}) है। मैं स्थानीय ग्राहकों को सेवा/उत्पाद देने के लिए यह सूक्ष्म उद्यम चला रहा/रही हूँ। "
                f"आवेदन के लिए मैं अपने आवश्यक दस्तावेज़ (केवल आधिकारिक पोर्टल या CSC पर) स्वयं जमा करूंगा/करूंगी।\"\n"
                "⚠️ महत्वपूर्ण: यह ऐप कोई फॉर्म जमा नहीं करता। कृपया जांचकर ही आधिकारिक पोर्टल पर उपयोग करें।"
            )
        else:
            demo = (
                f"🤖 [डेमो सरल विवरण — स्नैपशॉट जानकारी]\n"
                f"• {title} क्या है: {scheme['eligibility_summary_hi']}\n"
                f"• कहां आवेदन करें: केवल आधिकारिक पोर्टल ({scheme['source_url']}) या नजदीकी CSC केंद्र से।\n"
                "⚠️ पात्रता या स्वीकृति की कोई गारंटी नहीं है; अंतिम नियम आधिकारिक वेबसाइट पर जांचें।"
            )
    else:
        if mode_type == "draft_answer":
            demo = (
                f"🤖 [Demo Draft Answer — Review Before Use]\n"
                f"Scheme: {title}\n"
                f"Draft text: \"I am setting up {business} in {city} to serve {profile.get('target_customers') or 'local customers'}. "
                f"I want to build steady local income with small, transparent working capital and proper record keeping.\"\n"
                "⚠️ Reminder: This app never submits forms. Review carefully and verify all rules on the official portal."
            )
        else:
            demo = (
                f"🤖 [Demo Simple Explainer — Snapshot Info]\n"
                f"• What {title} is about: {scheme['eligibility_summary_en']}\n"
                f"• Where to apply: Only on the official portal ({scheme['source_url']}) or a verified CSC center.\n"
                "⚠️ No guarantee of eligibility or approval—always verify current rules on the official site."
            )
    return {"text": demo, "ai_mode": "demo_fallback", "uncertainty_flag": True}


def generate_whatsapp_draft(draft_type: str, details: str, profile: dict, lang: str) -> dict:
    business = profile.get("business_name") or ("Our Local Shop" if lang == "en" else "हमारी स्थानीय दुकान")
    city = profile.get("state_city") or ""

    prompt = (
        f"Write a short, polite WhatsApp {draft_type} for '{business}' ({city}). "
        f"Item/offer details: {details}. Keep it under 60 words, clear, warm, and ready to copy-paste."
    )
    text, _, ai_mode = _call_gemini(prompt, lang)
    if ai_mode == "gemini":
        return {"draft_text": text, "ai_mode": "gemini"}

    if lang == "hi":
        if draft_type == "product_description":
            draft = (
                f"✨ *{business}* की खास पेशकश!\n"
                f"📦 विवरण: {details or 'ताज़ा और भरोसेमंद गुणवत्ता वाला स्थानीय उत्पाद'}\n"
                f"📍 स्थान: {city or 'आपका नजदीकी क्षेत्र'}\n"
                "ऑर्डर या जानकारी के लिए इसी व्हाट्सएप पर मैसेज करें। धन्यवाद! 🙏"
            )
        else:
            draft = (
                f"नमस्ते जी! 🙏 *{business}* ({city or 'स्थानीय सेवा'}) से संदेश।\n"
                f"{details or 'आज का ताज़ा स्टॉक उपलब्ध है!'} \n"
                "अगर आप ऑर्डर बुक करना चाहते हैं तो कृपया 'YES' लिखकर भेजें।"
            )
    else:
        if draft_type == "product_description":
            draft = (
                f"✨ Fresh from *{business}* ({city or 'Local'})!\n"
                f"📦 Product: {details or 'Quality local product made with care'}\n"
                "✅ Fair pricing & reliable local service.\n"
                "Reply on WhatsApp to place your order today!"
            )
        else:
            draft = (
                f"Namaste! 🙏 Quick update from *{business}* ({city or 'Local'}):\n"
                f"{details or 'Fresh stock is ready for pickup and local delivery today.'}\n"
                "Reply YES to reserve yours or ask any question!"
            )
    return {"draft_text": draft, "ai_mode": "demo_fallback"}
