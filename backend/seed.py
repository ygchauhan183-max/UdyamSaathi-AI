import json
from datetime import date
from app.extensions import db
from app.models import CSCCenter, Scheme


SAMPLE_SCHEMES = [
    {
        "title_en": "Udyam Registration (MSME Recognition)",
        "title_hi": "उद्यम पंजीकरण (MSME मान्यता)",
        "category": "registration",
        "state_scope": "All India",
        "funding_type": "registration_benefits",
        "eligibility_summary_en": (
            "Snapshot summary: For micro, small, and medium enterprises in manufacturing or services. "
            "Free online registration on the official Ministry of MSME portal. Verify current investment/turnover limits officially."
        ),
        "eligibility_summary_hi": (
            "स्नैपशॉट सारांश: निर्माण या सेवा क्षेत्र के सूक्ष्म, लघु और मध्यम उद्यमों के लिए। "
            "आधिकारिक MSME पोर्टल पर निःशुल्क ऑनलाइन पंजीकरण। कृपया वर्तमान सीमाएं आधिकारिक पोर्टल पर जांचें।"
        ),
        "required_docs": [
            "PAN card (enter directly on official portal only)",
            "Bank account details (enter on official portal only)",
            "Business address & NIC activity code",
            "Aadhaar verification (only on official govt portal, NEVER here)",
        ],
        "deadline_date": None,
        "application_url": "https://udyamregistration.gov.in/",
        "source_name": "Ministry of MSME — Udyam Registration Portal (Snapshot)",
        "source_url": "https://udyamregistration.gov.in/",
        "last_verified_date": date(2026, 3, 1),
        "data_status": "snapshot",
    },
    {
        "title_en": "Pradhan Mantri MUDRA Yojana (PMMY)",
        "title_hi": "प्रधानमंत्री मुद्रा योजना (PMMY)",
        "category": "micro_business_loan",
        "state_scope": "All India",
        "funding_type": "loan",
        "eligibility_summary_en": (
            "Snapshot summary: Collateral-free institutional credit for non-farm micro enterprises (Shishu, Kishore, Tarun categories) "
            "via participating banks, NBFCs, and MFIs. Loan approval depends solely on lender assessment."
        ),
        "eligibility_summary_hi": (
            "स्नैपशॉट सारांश: गैर-कृषि सूक्ष्म उद्यमों (शिशु, किशोर, तरुण श्रेणी) के लिए बैंकों/NBFC के माध्यम से "
            "बिना गारंटी ऋण सहायता। स्वीकृति पूरी तरह बैंक/संस्था के मूल्यांकन पर निर्भर करती है।"
        ),
        "required_docs": [
            "Business plan & machinery/stock quotation",
            "Identity & address proof (submit at bank/official portal only)",
            "Passport-size photographs",
            "Existing bank statement (if applicable)",
        ],
        "deadline_date": None,
        "application_url": "https://www.mudra.org.in/",
        "source_name": "MUDRA / Dept of Financial Services (Snapshot)",
        "source_url": "https://www.mudra.org.in/",
        "last_verified_date": date(2026, 3, 1),
        "data_status": "snapshot",
    },
    {
        "title_en": "PM SVANidhi (Street Vendors Micro-Credit)",
        "title_hi": "पीएम स्वनिधि (स्ट्रीट वेंडर सूक्ष्म ऋण)",
        "category": "street_vendor",
        "state_scope": "All India",
        "funding_type": "loan",
        "eligibility_summary_en": (
            "Snapshot summary: Working capital micro-loan support for urban/peri-urban street vendors verified by Urban Local Bodies (ULBs). "
            "Check current tranche rules and ULB eligibility on the official portal."
        ),
        "eligibility_summary_hi": (
            "स्नैपशॉट सारांश: नगर निकाय (ULB) द्वारा सत्यापित स्ट्रीट वेंडरों के लिए कार्यशील पूंजी सूक्ष्म ऋण सहायता। "
            "नवीनतम नियम और पात्रता आधिकारिक पोर्टल पर अवश्य जांचें।"
        ),
        "required_docs": [
            "Vending Certificate / Letter of Recommendation from ULB/TVC",
            "KYC documents (submit at CSC / official portal only)",
            "Active savings bank account",
        ],
        "deadline_date": None,
        "application_url": "https://pmsvanidhi.mohua.gov.in/",
        "source_name": "Ministry of Housing & Urban Affairs (Snapshot)",
        "source_url": "https://pmsvanidhi.mohua.gov.in/",
        "last_verified_date": date(2026, 3, 1),
        "data_status": "snapshot",
    },
    {
        "title_en": "PMEGP (PM Employment Generation Programme)",
        "title_hi": "पीएमईजीपी (प्रधानमंत्री रोजगार सृजन कार्यक्रम)",
        "category": "manufacturing_service",
        "state_scope": "All India",
        "funding_type": "subsidy_loan",
        "eligibility_summary_en": (
            "Snapshot summary: Credit-linked subsidy programme implemented by KVIC/KVIB/DIC for new micro-enterprises in manufacturing or services. "
            "Subsidy percentage depends on category and rural/urban location—confirm exact slab on KVIC portal."
        ),
        "eligibility_summary_hi": (
            "स्नैपशॉट सारांश: नए विनिर्माण या सेवा सूक्ष्म उद्यमों के लिए KVIC/DIC द्वारा संचालित ऋण-आधारित सब्सिडी योजना। "
            "सटीक सब्सिडी दर और पात्रता KVIC पोर्टल पर जांचें।"
        ),
        "required_docs": [
            "Detailed Project Report (DPR)",
            "Educational qualification certificate (where applicable)",
            "Rural/Urban area & category certificate (if claiming special slab)",
            "EDP training willingness / certificate",
        ],
        "deadline_date": None,
        "application_url": "https://www.kviconline.gov.in/pmegpeportal/",
        "source_name": "KVIC PMEGP e-Portal (Snapshot)",
        "source_url": "https://www.kviconline.gov.in/pmegpeportal/",
        "last_verified_date": date(2026, 3, 1),
        "data_status": "snapshot",
    },
    {
        "title_en": "Stand-Up India (Women & SC/ST Entrepreneurs)",
        "title_hi": "स्टैंड-अप इंडिया (महिला एवं अनुसूचित जाति/जनजाति उद्यमी)",
        "category": "women_entrepreneur",
        "state_scope": "All India",
        "funding_type": "loan",
        "eligibility_summary_en": (
            "Snapshot summary: Facilitates bank loans for greenfield enterprises set up by women or SC/ST founders in manufacturing, services, trading, or agri-allied activities. "
            "Confirm current bank branch norms and eligibility directly."
        ),
        "eligibility_summary_hi": (
            "स्नैपशॉट सारांश: महिला या SC/ST संस्थापकों द्वारा नए (ग्रीनफील्ड) उद्यम शुरू करने के लिए बैंक ऋण सुविधा। "
            "नियम व पात्रता संबंधित बैंक शाखा या आधिकारिक पोर्टल से सत्यापित करें।"
        ),
        "required_docs": [
            "Greenfield business project report & cost breakdown",
            "Proof of identity, residence, and business premises",
            "Category proof (where applicable)",
            "Bank loan application via Stand-Up Mitra / bank branch",
        ],
        "deadline_date": None,
        "application_url": "https://www.standupmitra.in/",
        "source_name": "SIDBI Stand-Up Mitra (Snapshot)",
        "source_url": "https://www.standupmitra.in/",
        "last_verified_date": date(2026, 3, 1),
        "data_status": "snapshot",
    },
    {
        "title_en": "DAY-NRLM / Mahila SHG Enterprise Support",
        "title_hi": "दीनदयाल अंत्योदय योजना - NRLM (महिला स्वयं सहायता समूह)",
        "category": "women_entrepreneur",
        "state_scope": "Uttar Pradesh / Bihar / Rajasthan / MP (State SRLMs)",
        "funding_type": "grant_shg",
        "eligibility_summary_en": (
            "Snapshot summary: Community Investment Fund, Revolving Fund, and bank linkage for rural women Self-Help Groups (SHGs) via State Rural Livelihood Missions (SRLMs). "
            "Visit your Block Mission Management Unit (BMMU) or official portal to verify local SHG rules."
        ),
        "eligibility_summary_hi": (
            "स्नैपशॉट सारांश: ग्रामीण महिला स्वयं सहायता समूहों (SHG) के लिए राज्य ग्रामीण आजीविका मिशन (SRLM) के माध्यम से पूंजी व बैंक लिंकेज सहायता। "
            "स्थानीय नियमों के लिए अपने ब्लॉक मिशन कार्यालय या आधिकारिक पोर्टल पर संपर्क करें।"
        ),
        "required_docs": [
            "SHG membership & meeting register record",
            "SHG bank account & resolution copy",
            "Micro-enterprise activity plan",
        ],
        "deadline_date": None,
        "application_url": "https://nrlm.gov.in/",
        "source_name": "Ministry of Rural Development — DAY-NRLM (Snapshot)",
        "source_url": "https://nrlm.gov.in/",
        "last_verified_date": date(2026, 3, 1),
        "data_status": "snapshot",
    },
    {
        "title_en": "FSSAI Basic Registration (Small Food Business)",
        "title_hi": "FSSAI बेसिक पंजीकरण (छोटा खाद्य व्यवसाय)",
        "category": "food_compliance",
        "state_scope": "All India",
        "funding_type": "compliance",
        "eligibility_summary_en": (
            "Snapshot summary: Mandatory food safety registration for petty food manufacturers, home kitchens, tiffin services, tea stalls, and kirana food sellers. "
            "Verify exact turnover threshold and fee directly on the FoSCoS FSSAI portal."
        ),
        "eligibility_summary_hi": (
            "स्नैपशॉट सारांश: छोटे खाद्य निर्माताओं, होम किचन, टिफिन सेवा और खाद्य विक्रेताओं के लिए आवश्यक पंजीकरण। "
            "सटीक टर्नओवर सीमा और शुल्क FoSCoS FSSAI पोर्टल पर जांचें।"
        ),
        "required_docs": [
            "Passport photo of food business operator",
            "Address proof of kitchen/shop",
            "Food category list & declaration form",
        ],
        "deadline_date": None,
        "application_url": "https://foscos.fssai.gov.in/",
        "source_name": "FSSAI FoSCoS Official Portal (Snapshot)",
        "source_url": "https://foscos.fssai.gov.in/",
        "last_verified_date": date(2026, 3, 1),
        "data_status": "snapshot",
    },
]


SAMPLE_CSC_CENTERS = [
    {
        "name": "CSC Digital Seva Kendra — Varanasi Sadar (Sample)",
        "state": "Uttar Pradesh",
        "district_city": "Varanasi",
        "address": "Near Block Development Office, Cantt Road, Varanasi (Verify exact VLE address via CSC Locator)",
        "services_summary": "Udyam portal assistance, FSSAI basic form help, PM SVANidhi/PMEGP application guidance, document scanning.",
        "contact_note": "Use official CSC Locator to confirm nearest active Village Level Entrepreneur (VLE) timings.",
        "source_url": "https://locator.csccloud.in/",
        "last_verified_date": date(2026, 3, 1),
    },
    {
        "name": "CSC e-Governance Center — Sanganer Block (Sample)",
        "state": "Rajasthan",
        "district_city": "Jaipur",
        "address": "Main Market Road, Sanganer, Jaipur (Verify exact VLE address via CSC Locator)",
        "services_summary": "Udyam registration support, bank correspondence help, govt portal printing & upload.",
        "contact_note": "Confirm service charges & official receipts before paying any CSC facilitation fee.",
        "source_url": "https://locator.csccloud.in/",
        "last_verified_date": date(2026, 3, 1),
    },
    {
        "name": "CSC Digital Seva Point — Kankarbagh (Sample)",
        "state": "Bihar",
        "district_city": "Patna",
        "address": "Sector B, Kankarbagh Main Road, Patna (Verify exact VLE address via CSC Locator)",
        "services_summary": "MSME Udyam filing help, PMEGP portal upload assistance, SHG document digitization.",
        "contact_note": "Always enter OTPs yourself directly on the official portal; never share OTPs.",
        "source_url": "https://locator.csccloud.in/",
        "last_verified_date": date(2026, 3, 1),
    },
    {
        "name": "CSC Jan Seva Kendra — Ujjain Central (Sample)",
        "state": "Madhya Pradesh",
        "district_city": "Ujjain",
        "address": "Freeganj Commercial Area, Ujjain (Verify exact VLE address via CSC Locator)",
        "services_summary": "Udyam, FSSAI FoSCoS filing support, scholarship & artisan registration help.",
        "contact_note": "Check official CSC Locator portal for verified district center timings.",
        "source_url": "https://locator.csccloud.in/",
        "last_verified_date": date(2026, 3, 1),
    },
    {
        "name": "CSC Maha e-Seva Kendra — Satara Town (Sample)",
        "state": "Maharashtra",
        "district_city": "Satara",
        "address": "Powai Naka Area, Satara (Verify exact VLE address via CSC Locator)",
        "services_summary": "Udyam registration, Shop Act / Gumasta guidance, PMEGP & Mudra document prep.",
        "contact_note": "Verify exact address and current VLE phone number on locator.csccloud.in.",
        "source_url": "https://locator.csccloud.in/",
        "last_verified_date": date(2026, 3, 1),
    },
]


def seed_database() -> None:
    if Scheme.query.count() == 0:
        for item in SAMPLE_SCHEMES:
            scheme = Scheme(
                title_en=item["title_en"],
                title_hi=item["title_hi"],
                category=item["category"],
                state_scope=item["state_scope"],
                funding_type=item["funding_type"],
                eligibility_summary_en=item["eligibility_summary_en"],
                eligibility_summary_hi=item["eligibility_summary_hi"],
                required_docs_json=json.dumps(item["required_docs"], ensure_ascii=False),
                deadline_date=item["deadline_date"],
                application_url=item["application_url"],
                source_name=item["source_name"],
                source_url=item["source_url"],
                last_verified_date=item["last_verified_date"],
                data_status=item["data_status"],
            )
            db.session.add(scheme)

    if CSCCenter.query.count() == 0:
        for center in SAMPLE_CSC_CENTERS:
            db.session.add(CSCCenter(**center))

    db.session.commit()


if __name__ == "__main__":
    from app import create_app

    app = create_app()
    with app.app_context():
        db.create_all()
        seed_database()
        print(
            f"Seeded {Scheme.query.count()} snapshot schemes and {CSCCenter.query.count()} sample CSC centers."
        )
