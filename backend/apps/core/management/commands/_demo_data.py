"""Static data used by seed_demo. (Leading underscore: Django does not treat this file as a command.)"""
from typing import TypedDict

# (name, form, strength). Name doubles as generic name: all are common generics used in Indian OPDs.
DRUGS: list[tuple[str, str, str]] = [
    # Analgesics / antipyretics
    ("Paracetamol", "TABLET", "500 mg"),
    ("Paracetamol", "TABLET", "650 mg"),
    ("Paracetamol", "SYRUP", "250 mg/5 ml"),
    ("Ibuprofen", "TABLET", "400 mg"),
    ("Diclofenac", "TABLET", "50 mg"),
    ("Aceclofenac", "TABLET", "100 mg"),
    ("Aceclofenac + Paracetamol", "TABLET", "100/325 mg"),
    ("Naproxen", "TABLET", "500 mg"),
    ("Diclofenac", "OINTMENT", "1% gel"),
    ("Etoricoxib", "TABLET", "90 mg"),
    # Antibiotics / antimicrobials
    ("Amoxicillin", "CAPSULE", "500 mg"),
    ("Amoxicillin + Clavulanic acid", "TABLET", "625 mg"),
    ("Azithromycin", "TABLET", "500 mg"),
    ("Cefixime", "TABLET", "200 mg"),
    ("Cefuroxime", "TABLET", "500 mg"),
    ("Ciprofloxacin", "TABLET", "500 mg"),
    ("Levofloxacin", "TABLET", "500 mg"),
    ("Doxycycline", "CAPSULE", "100 mg"),
    ("Metronidazole", "TABLET", "400 mg"),
    ("Nitrofurantoin", "CAPSULE", "100 mg"),
    ("Ofloxacin + Ornidazole", "TABLET", "200/500 mg"),
    ("Albendazole", "TABLET", "400 mg"),
    ("Ivermectin", "TABLET", "12 mg"),
    ("Fluconazole", "TABLET", "150 mg"),
    # Antihistamines / respiratory
    ("Cetirizine", "TABLET", "10 mg"),
    ("Levocetirizine", "TABLET", "5 mg"),
    ("Fexofenadine", "TABLET", "120 mg"),
    ("Montelukast + Levocetirizine", "TABLET", "10/5 mg"),
    ("Chlorpheniramine", "TABLET", "4 mg"),
    ("Dextromethorphan", "SYRUP", "10 mg/5 ml"),
    ("Ambroxol", "SYRUP", "30 mg/5 ml"),
    ("Salbutamol inhaler", "OTHER", "100 mcg/puff"),
    ("Budesonide + Formoterol inhaler", "OTHER", "200/6 mcg"),
    ("Xylometazoline nasal drops", "DROPS", "0.1%"),
    # Gastrointestinal
    ("Pantoprazole", "TABLET", "40 mg"),
    ("Omeprazole", "CAPSULE", "20 mg"),
    ("Rabeprazole", "TABLET", "20 mg"),
    ("Famotidine", "TABLET", "20 mg"),
    ("Domperidone", "TABLET", "10 mg"),
    ("Ondansetron", "TABLET", "4 mg"),
    ("Pantoprazole + Domperidone", "CAPSULE", "40/30 mg"),
    ("Magnesium hydroxide + Aluminium hydroxide", "SYRUP", "Antacid"),
    ("Oral Rehydration Salts", "OTHER", "21 g sachet"),
    ("Loperamide", "CAPSULE", "2 mg"),
    ("Lactulose", "SYRUP", "10 g/15 ml"),
    ("Dicyclomine", "TABLET", "10 mg"),
    ("Racecadotril", "CAPSULE", "100 mg"),
    # Diabetes
    ("Metformin", "TABLET", "500 mg"),
    ("Metformin SR", "TABLET", "1000 mg"),
    ("Glimepiride", "TABLET", "1 mg"),
    ("Gliclazide", "TABLET", "80 mg"),
    ("Sitagliptin", "TABLET", "100 mg"),
    ("Vildagliptin", "TABLET", "50 mg"),
    ("Insulin Glargine", "INJECTION", "100 IU/ml"),
    # Cardiovascular
    ("Amlodipine", "TABLET", "5 mg"),
    ("Telmisartan", "TABLET", "40 mg"),
    ("Losartan", "TABLET", "50 mg"),
    ("Telmisartan + Hydrochlorothiazide", "TABLET", "40/12.5 mg"),
    ("Metoprolol succinate", "TABLET", "50 mg"),
    ("Atenolol", "TABLET", "50 mg"),
    ("Ramipril", "TABLET", "5 mg"),
    ("Atorvastatin", "TABLET", "10 mg"),
    ("Rosuvastatin", "TABLET", "10 mg"),
    ("Aspirin", "TABLET", "75 mg"),
    ("Clopidogrel", "TABLET", "75 mg"),
    ("Furosemide", "TABLET", "40 mg"),
    # Endocrine / steroids
    ("Levothyroxine", "TABLET", "50 mcg"),
    ("Prednisolone", "TABLET", "10 mg"),
    # Vitamins / supplements
    ("Cholecalciferol (Vitamin D3)", "CAPSULE", "60000 IU"),
    ("Calcium carbonate + Vitamin D3", "TABLET", "500 mg/250 IU"),
    ("Methylcobalamin", "TABLET", "1500 mcg"),
    ("Ferrous ascorbate + Folic acid", "TABLET", "100 mg/1.5 mg"),
    ("Folic acid", "TABLET", "5 mg"),
    ("Vitamin B complex", "CAPSULE", ""),
    # Topical / eye
    ("Clotrimazole", "OINTMENT", "1%"),
    ("Mupirocin", "OINTMENT", "2%"),
    ("Hydrocortisone", "OINTMENT", "1%"),
    ("Ciprofloxacin eye drops", "DROPS", "0.3%"),
    ("Carboxymethylcellulose eye drops", "DROPS", "0.5%"),
    # Neuro
    ("Pregabalin", "CAPSULE", "75 mg"),
]


class RxLine(TypedDict):
    drug: str  # must match a DRUGS name
    strength: str
    dose: str
    frequency: str
    timing: str
    days: int


class Scenario(TypedDict):
    complaints: list[tuple[str, int, str]]
    diagnosis: tuple[str, str]
    ros: dict[str, list[str]]
    hpi: dict[str, str]
    severity: int
    exam_general: str
    exam_systemic: dict[str, str]
    body_map: list[dict[str, object]]
    rx: list[RxLine]
    investigations: str
    advice: str


def rx(drug: str, strength: str, dose: str, frequency: str, timing: str, days: int) -> RxLine:
    return {"drug": drug, "strength": strength, "dose": dose, "frequency": frequency, "timing": timing, "days": days}


NORMAL_EXAM = {
    "cardiovascular": "S1 S2 heard, no murmur",
    "respiratory": "Bilateral air entry equal, no added sounds",
    "abdomen": "Soft, non-tender, no organomegaly",
    "cns": "Conscious, oriented, no focal deficit",
}

SCENARIOS: list[Scenario] = [
    {
        "complaints": [("Fever", 3, "DAYS"), ("Body ache", 3, "DAYS"), ("Headache", 2, "DAYS")],
        "diagnosis": ("Acute viral fever", "B34.9"),
        "ros": {"general": ["fever", "fatigue"], "musculoskeletal": ["myalgia"], "neurological": ["headache"]},
        "hpi": {"onset": "Sudden", "character": "Intermittent high-grade fever with chills", "timing": "Evenings worse"},
        "severity": 5,
        "exam_general": "Febrile, mildly dehydrated, no pallor, no icterus, no lymphadenopathy",
        "exam_systemic": NORMAL_EXAM,
        "body_map": [],
        "rx": [
            rx("Paracetamol", "650 mg", "1 tablet", "1-1-1", "AFTER_FOOD", 5),
            rx("Cetirizine", "10 mg", "1 tablet", "0-0-1", "AFTER_FOOD", 3),
        ],
        "investigations": "CBC, Dengue NS1 if fever persists beyond 5 days",
        "advice": "Plenty of oral fluids, rest. Return if bleeding, rash or persistent vomiting.",
    },
    {
        "complaints": [("Cough", 5, "DAYS"), ("Sore throat", 4, "DAYS"), ("Running nose", 5, "DAYS")],
        "diagnosis": ("Acute upper respiratory tract infection", "J06.9"),
        "ros": {"respiratory": ["cough"], "ent": ["sore throat", "nasal discharge"], "general": ["mild fever"]},
        "hpi": {"onset": "Gradual", "character": "Dry cough, worse at night", "timing": "Night"},
        "severity": 4,
        "exam_general": "Afebrile, throat congested, tonsils not enlarged",
        "exam_systemic": NORMAL_EXAM,
        "body_map": [],
        "rx": [
            rx("Levocetirizine", "5 mg", "1 tablet", "0-0-1", "AFTER_FOOD", 5),
            rx("Dextromethorphan", "10 mg/5 ml", "10 ml", "1-0-1", "AFTER_FOOD", 5),
            rx("Paracetamol", "500 mg", "1 tablet", "SOS", "AFTER_FOOD", 3),
        ],
        "investigations": "",
        "advice": "Warm saline gargles 3 times a day, steam inhalation.",
    },
    {
        "complaints": [("Burning in upper abdomen", 2, "WEEKS"), ("Sour belching", 2, "WEEKS")],
        "diagnosis": ("Gastro-oesophageal reflux disease", "K21.9"),
        "ros": {"gastrointestinal": ["heartburn", "regurgitation"]},
        "hpi": {"onset": "Gradual", "location": "Epigastrium", "character": "Burning",
                "aggravating": "Spicy food, lying down after meals", "relieving": "Antacids"},
        "severity": 4,
        "exam_general": "Comfortable, vitals stable",
        "exam_systemic": {**NORMAL_EXAM, "abdomen": "Mild epigastric tenderness, no guarding"},
        "body_map": [{"view": "front", "x": 0.5, "y": 0.42, "label": "Epigastric burning", "pain": 4}],
        "rx": [
            rx("Pantoprazole + Domperidone", "40/30 mg", "1 capsule", "1-0-0", "BEFORE_FOOD", 14),
            rx("Magnesium hydroxide + Aluminium hydroxide", "Antacid", "10 ml", "SOS", "AFTER_FOOD", 14),
        ],
        "investigations": "",
        "advice": "Small frequent meals, avoid spicy/oily food, no meals 2 hours before bed, raise head end.",
    },
    {
        "complaints": [("Headache", 1, "MONTHS"), ("Giddiness", 2, "WEEKS")],
        "diagnosis": ("Essential hypertension", "I10"),
        "ros": {"neurological": ["occipital headache", "giddiness"], "cardiovascular": []},
        "hpi": {"onset": "Gradual", "location": "Occipital", "character": "Dull ache", "timing": "Morning"},
        "severity": 3,
        "exam_general": "Overweight, no pedal oedema",
        "exam_systemic": NORMAL_EXAM,
        "body_map": [{"view": "back", "x": 0.5, "y": 0.06, "label": "Occipital headache", "pain": 3}],
        "rx": [rx("Amlodipine", "5 mg", "1 tablet", "1-0-0", "AFTER_FOOD", 30)],
        "investigations": "Lipid profile, serum creatinine, ECG, urine routine",
        "advice": "Salt below 5 g/day, 30 minutes brisk walk daily, home BP log.",
    },
    {
        "complaints": [("Increased thirst", 1, "MONTHS"), ("Frequent urination", 1, "MONTHS"), ("Tiredness", 2, "MONTHS")],
        "diagnosis": ("Type 2 diabetes mellitus without complications", "E11.9"),
        "ros": {"endocrine": ["polydipsia", "polyuria"], "general": ["fatigue"], "genitourinary": ["nocturia"]},
        "hpi": {"onset": "Insidious", "character": "Progressive tiredness", "timing": "Constant"},
        "severity": 3,
        "exam_general": "Obese, acanthosis nigricans on neck",
        "exam_systemic": NORMAL_EXAM,
        "body_map": [],
        "rx": [rx("Metformin", "500 mg", "1 tablet", "1-0-1", "AFTER_FOOD", 30)],
        "investigations": "HbA1c, fasting and post-prandial blood sugar, lipid profile, urine microalbumin",
        "advice": "Diabetic diet, avoid sugar and refined flour, daily walk, foot care.",
    },
    {
        "complaints": [("Low back pain", 10, "DAYS")],
        "diagnosis": ("Low back pain (mechanical)", "M54.5"),
        "ros": {"musculoskeletal": ["back pain", "stiffness"], "neurological": []},
        "hpi": {"onset": "After lifting a heavy bag", "location": "Lower back", "character": "Aching",
                "aggravating": "Bending forward", "relieving": "Rest", "radiation": "None"},
        "severity": 6,
        "exam_general": "Walks with discomfort",
        "exam_systemic": {**NORMAL_EXAM, "musculoskeletal": "Paraspinal tenderness L4-L5, SLR negative bilaterally"},
        "body_map": [{"view": "back", "x": 0.5, "y": 0.55, "label": "Lumbar pain", "pain": 6}],
        "rx": [
            rx("Aceclofenac + Paracetamol", "100/325 mg", "1 tablet", "1-0-1", "AFTER_FOOD", 5),
            rx("Pantoprazole", "40 mg", "1 tablet", "1-0-0", "BEFORE_FOOD", 5),
            rx("Diclofenac", "1% gel", "Apply locally", "1-1-1", "ANY", 7),
        ],
        "investigations": "",
        "advice": "Avoid lifting weights, back extension exercises after pain settles, firm mattress.",
    },
    {
        "complaints": [("Burning urination", 3, "DAYS"), ("Frequent urination", 3, "DAYS")],
        "diagnosis": ("Urinary tract infection", "N39.0"),
        "ros": {"genitourinary": ["dysuria", "frequency", "urgency"], "general": ["low-grade fever"]},
        "hpi": {"onset": "Sudden", "character": "Burning while passing urine", "timing": "Every void"},
        "severity": 5,
        "exam_general": "Afebrile, well hydrated",
        "exam_systemic": {**NORMAL_EXAM, "abdomen": "Mild suprapubic tenderness, renal angles non-tender"},
        "body_map": [{"view": "front", "x": 0.5, "y": 0.6, "label": "Suprapubic discomfort", "pain": 3}],
        "rx": [rx("Nitrofurantoin", "100 mg", "1 capsule", "1-0-1", "AFTER_FOOD", 5)],
        "investigations": "Urine routine and culture",
        "advice": "Drink 3 litres of water a day, do not hold urine.",
    },
    {
        "complaints": [("Loose stools", 2, "DAYS"), ("Vomiting", 1, "DAYS"), ("Abdominal cramps", 2, "DAYS")],
        "diagnosis": ("Acute gastroenteritis", "A09"),
        "ros": {"gastrointestinal": ["diarrhoea", "vomiting", "cramps"], "general": ["weakness"]},
        "hpi": {"onset": "After eating outside", "character": "Watery stools 6-7 times a day, no blood"},
        "severity": 5,
        "exam_general": "Mild dehydration, tongue dry",
        "exam_systemic": {**NORMAL_EXAM, "abdomen": "Soft, diffuse mild tenderness, bowel sounds increased"},
        "body_map": [{"view": "front", "x": 0.5, "y": 0.5, "label": "Cramping", "pain": 5}],
        "rx": [
            rx("Oral Rehydration Salts", "21 g sachet", "1 sachet in 1 L water", "Sip frequently", "ANY", 3),
            rx("Ondansetron", "4 mg", "1 tablet", "1-0-1", "BEFORE_FOOD", 2),
            rx("Racecadotril", "100 mg", "1 capsule", "1-1-1", "BEFORE_FOOD", 3),
        ],
        "investigations": "Stool routine if not better in 48 hours",
        "advice": "ORS after every loose stool, light home food, boiled water.",
    },
    {
        "complaints": [("Sneezing", 2, "WEEKS"), ("Itchy eyes", 2, "WEEKS"), ("Blocked nose", 2, "WEEKS")],
        "diagnosis": ("Allergic rhinitis", "J30.4"),
        "ros": {"ent": ["sneezing", "nasal block"], "eyes": ["itching", "watering"]},
        "hpi": {"onset": "Seasonal", "aggravating": "Dust, morning cold air", "timing": "Mornings"},
        "severity": 3,
        "exam_general": "Pale boggy nasal mucosa, allergic shiners",
        "exam_systemic": NORMAL_EXAM,
        "body_map": [],
        "rx": [
            rx("Montelukast + Levocetirizine", "10/5 mg", "1 tablet", "0-0-1", "AFTER_FOOD", 14),
            rx("Xylometazoline nasal drops", "0.1%", "2 drops each nostril", "1-0-1", "ANY", 5),
        ],
        "investigations": "",
        "advice": "Avoid dust, use a mask outdoors, wash bedding weekly in hot water.",
    },
    {
        "complaints": [("Knee pain", 6, "MONTHS"), ("Morning stiffness", 3, "MONTHS")],
        "diagnosis": ("Primary osteoarthritis of knee", "M17.9"),
        "ros": {"musculoskeletal": ["knee pain", "crepitus", "stiffness"]},
        "hpi": {"onset": "Gradual", "location": "Both knees, right more", "character": "Aching",
                "aggravating": "Climbing stairs, squatting", "relieving": "Rest"},
        "severity": 6,
        "exam_general": "Overweight, antalgic gait",
        "exam_systemic": {**NORMAL_EXAM, "musculoskeletal": "Bilateral knee crepitus, medial joint line tenderness"},
        "body_map": [
            {"view": "front", "x": 0.42, "y": 0.75, "label": "Right knee", "pain": 6},
            {"view": "front", "x": 0.58, "y": 0.75, "label": "Left knee", "pain": 4},
        ],
        "rx": [
            rx("Etoricoxib", "90 mg", "1 tablet", "0-0-1", "AFTER_FOOD", 7),
            rx("Calcium carbonate + Vitamin D3", "500 mg/250 IU", "1 tablet", "0-1-0", "AFTER_FOOD", 30),
        ],
        "investigations": "X-ray both knees AP and lateral standing, serum vitamin D",
        "advice": "Weight reduction, quadriceps strengthening exercises, avoid squatting and Indian toilet.",
    },
    {
        "complaints": [("Weakness", 2, "MONTHS"), ("Breathlessness on exertion", 1, "MONTHS")],
        "diagnosis": ("Iron deficiency anaemia", "D50.9"),
        "ros": {"general": ["fatigue"], "cardiovascular": ["exertional breathlessness"], "skin": ["pallor"]},
        "hpi": {"onset": "Insidious", "character": "Easy fatigability", "timing": "Constant"},
        "severity": 4,
        "exam_general": "Pallor present, koilonychia absent, no pedal oedema",
        "exam_systemic": {**NORMAL_EXAM, "cardiovascular": "S1 S2 heard, soft ejection systolic murmur"},
        "body_map": [],
        "rx": [
            rx("Ferrous ascorbate + Folic acid", "100 mg/1.5 mg", "1 tablet", "0-1-0", "AFTER_FOOD", 30),
            rx("Albendazole", "400 mg", "1 tablet", "0-0-1", "AFTER_FOOD", 1),
        ],
        "investigations": "CBC with peripheral smear, serum ferritin, stool for occult blood",
        "advice": "Iron-rich diet (green leafy vegetables, jaggery, dates), take iron with lemon water, not with tea.",
    },
    {
        "complaints": [("Headache", 1, "WEEKS"), ("Neck stiffness", 1, "WEEKS")],
        "diagnosis": ("Tension-type headache", "G44.2"),
        "ros": {"neurological": ["band-like headache"], "musculoskeletal": ["neck stiffness"], "psychiatric": ["work stress"]},
        "hpi": {"onset": "Gradual", "location": "Both temples, band-like", "character": "Pressing",
                "aggravating": "Long screen time", "relieving": "Sleep"},
        "severity": 4,
        "exam_general": "Comfortable, trapezius tenderness",
        "exam_systemic": NORMAL_EXAM,
        "body_map": [{"view": "front", "x": 0.5, "y": 0.04, "label": "Band-like headache", "pain": 4}],
        "rx": [rx("Naproxen", "500 mg", "1 tablet", "SOS", "AFTER_FOOD", 5)],
        "investigations": "",
        "advice": "Screen breaks every hour, 7-8 hours of sleep, neck stretches.",
    },
]

ALLERGIES = [
    ("Penicillin", "Skin rash", "MODERATE"),
    ("Sulfa drugs", "Hives", "MODERATE"),
    ("Aspirin", "Wheezing", "SEVERE"),
    ("Peanuts", "Lip swelling", "SEVERE"),
    ("Dust mites", "Sneezing", "MILD"),
    ("Ibuprofen", "Gastric upset", "MILD"),
    ("Shellfish", "Urticaria", "MODERATE"),
]

CONDITIONS = [
    ("Hypertension", "Telmisartan", "40 mg", "1-0-0"),
    ("Type 2 diabetes mellitus", "Metformin", "500 mg", "1-0-1"),
    ("Hypothyroidism", "Levothyroxine", "50 mcg", "1-0-0 empty stomach"),
    ("Bronchial asthma", "Budesonide + Formoterol inhaler", "200/6 mcg", "1 puff twice daily"),
    ("Dyslipidaemia", "Atorvastatin", "10 mg", "0-0-1"),
    ("Pulmonary tuberculosis (treated)", "", "", ""),
    ("Typhoid fever", "", "", ""),
]

SURGERIES = [
    ("Appendectomy", "City General Hospital"),
    ("Laparoscopic cholecystectomy", "Sunrise Multispeciality Hospital"),
    ("Caesarean section", "Lotus Maternity Home"),
    ("Cataract surgery (right eye)", "Clear Vision Eye Centre"),
    ("Inguinal hernia repair", "District Hospital"),
]

FAMILY_CONDITIONS = ["Hypertension", "Type 2 diabetes mellitus", "Coronary artery disease", "Stroke", "Asthma",
                     "Hypothyroidism", "Breast cancer"]

VACCINES = ["COVID-19 (Covishield) dose 2", "COVID-19 booster", "Tetanus toxoid", "Hepatitis B (3 doses)",
            "Influenza (annual)", "Typhoid conjugate"]

CITIES = ["Pune", "Mumbai", "Nashik", "Nagpur", "Thane", "Aurangabad"]

OCCUPATIONS = ["Teacher", "Software engineer", "Shopkeeper", "Homemaker", "Driver", "Student", "Accountant",
               "Farmer", "Nurse", "Retired", "Electrician", "Bank clerk"]
