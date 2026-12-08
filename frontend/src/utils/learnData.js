/**
 * Medically responsible educational content for DermAI Interactive Learn Hub.
 * All guidance is strictly informational, structured for scalability, and promotes clinical dermatologist evaluation.
 */

// ============================================================================
// 1. DISEASE LIBRARY: All Seven Supported DermAI Classes
// ============================================================================
export const DISEASE_LIBRARY = [
  {
    id: "melanoma",
    code: "MEL",
    name: "Melanoma",
    category: "Malignant Neoplasm",
    tier: "High Priority",
    urgencyColor: "#EF4444",
    urgencyBg: "#FEF2F2",
    badge: "Malignant Skin Cancer",
    illustrationKey: "melanoma",
    overview:
      "Melanoma is the most serious form of cutaneous malignancy, originating in pigment-producing melanocytes. While it accounts for approximately 1% of all skin cancers, it is responsible for the vast majority of skin cancer deaths due to its propensity for early metastatic spread if neglected. When caught early (in situ or thin lesions), surgical excision achieves a 5-year survival rate exceeding 99%.",
    commonCharacteristics: [
      "Asymmetrical silhouette where one half fails to match the other half in shape or contour.",
      "Irregular, scalloped, notched, or poorly defined border margins.",
      "Variegated coloring: uneven combinations of tan, dark brown, jet black, red, white, or slate-blue.",
      "Diameter frequently exceeds 6 millimeters (approx. pencil eraser size), though early forms can be smaller.",
      "Continuous evolution: rapid changes in size, shape, surface elevation, or new symptoms like bleeding.",
    ],
    riskFactors: [
      "History of severe, blistering sunburns, particularly during childhood or adolescence.",
      "High total mole count (>50 common nevi) or presence of atypical / dysplastic nevi.",
      "Fair skin phototype (Fitzpatrick Type I or II), red or blonde hair, blue/green eyes, and freckles.",
      "Personal or first-degree family history of cutaneous melanoma (e.g. CDKN2A genetic variants).",
      "Regular use of indoor UV tanning beds or severe cumulative sun exposure.",
    ],
    generalAwareness:
      "Melanoma can appear anywhere on the human body, including sun-shielded areas such as soles of the feet, under fingernails (subungual), palms, or mucous membranes. The 'Ugly Duckling' rule is a primary clinical guide: any mole that stands out as distinctly discordant from other spots warrants immediate professional evaluation.",
    whenToSeekAttention: [
      "Any mole that begins to itch, hurt, sting, or bleed spontaneously without trauma.",
      "A dark or pigmented spot that rapidly changes in outline, size, or surface elevation.",
      "A new dark streak under a fingernail or toenail not preceded by physical injury.",
      "Any new pigmented, flesh-colored, or pink nodule appearing on adults over age 40.",
    ],
  },
  {
    id: "melanocytic-nevus",
    code: "NEV",
    name: "Melanocytic Nevus",
    category: "Benign Melanocytic Lesion",
    tier: "Low Priority",
    urgencyColor: "#10B981",
    urgencyBg: "#E6FBF2",
    badge: "Common Benign Mole",
    illustrationKey: "nevus",
    overview:
      "A melanocytic nevus (commonly called a mole) is a harmless, benign localized proliferation of melanocytes. Common nevi are exceptionally widespread; fair-skinned adults routinely have between 10 and 40 nevi. They develop throughout childhood, adolescence, and early adulthood, and remain morphologically stable over decades.",
    commonCharacteristics: [
      "Symmetrical circular or oval outline with sharp, smooth, well-defined border margins.",
      "Uniform coloration: consistent tan, medium brown, or flesh tone throughout.",
      "Small diameter, typically under 5–6 millimeters across.",
      "Can be completely flat (junctional nevus) or slightly elevated / dome-shaped (compound or intradermal nevus).",
      "Long-term morphological stability with minimal change over extended adult life.",
    ],
    riskFactors: [
      "Genetic inheritance and familial tendency toward high mole counts.",
      "Cumulative sun exposure during childhood and adolescence.",
      "Hormonal fluctuations during puberty or pregnancy (may cause mild, uniform enlargement).",
    ],
    generalAwareness:
      "The overwhelming majority of common nevi remain benign throughout life and never undergo malignant transformation. However, individuals with more than 50 common nevi or several atypical nevi have an elevated statistical baseline risk for melanoma and benefit from regular full-body skin self-checks and annual dermatological checkups.",
    whenToSeekAttention: [
      "A previously stable mole suddenly begins to expand, darken, or develop irregular jagged borders.",
      "A mole develops persistent localized itching, tenderness, or crusting.",
      "A mole bleeds spontaneously or forms satellite pigment specks in adjacent skin.",
      "A single mole looks completely different from all other moles on your body.",
    ],
  },
  {
    id: "basal-cell-carcinoma",
    code: "BCC",
    name: "Basal Cell Carcinoma",
    category: "Malignant Neoplasm",
    tier: "High Priority",
    urgencyColor: "#EF4444",
    urgencyBg: "#FEF2F2",
    badge: "Most Common Skin Cancer",
    illustrationKey: "bcc",
    overview:
      "Basal Cell Carcinoma (BCC) is the most frequent form of skin cancer and the most commonly diagnosed malignancy in humans worldwide. Arising from the basal cells of the lower epidermis, BCC typically grows slowly and exceptionally rarely metastasizes to distant organs. However, left untreated, it causes locally aggressive tissue infiltration, ulceration, and destruction of underlying facial cartilage and bone.",
    commonCharacteristics: [
      "Pearly, translucent, or shiny flesh-colored papule with rolled, rounded border margins.",
      "Fine arborizing telangiectasias (tiny branching blood vessels) clearly visible on the surface.",
      "Central depression or 'crater' that frequently ulcerates, bleeds, and crusts over repeatedly.",
      "Can present as a shiny, scar-like white or yellowish plaque (morpheaform BCC).",
      "Most commonly situated on chronically sun-exposed areas: face, nose, ears, neck, and scalp.",
    ],
    riskFactors: [
      "Chronic, cumulative lifetime exposure to solar ultraviolet (UV) radiation.",
      "Fair skin phototypes (Fitzpatrick Types I and II) that sunburn readily.",
      "Older age (>50 years), though incidence in young adults has risen sharply.",
      "Prior history of radiation therapy, arsenic exposure, or immunosuppression.",
    ],
    generalAwareness:
      "BCC is highly curable when treated in a timely manner. Gold-standard dermatological treatments include Mohs micrographic surgery (especially for cosmetically sensitive facial zones), standard surgical excision, and cryosurgery. Patients diagnosed with one BCC have a ~40% risk of developing another within 5 years.",
    whenToSeekAttention: [
      "A 'pimple' or sore on sun-exposed skin that bleeds easily, crusts over, and fails to heal after 3–4 weeks.",
      "A persistent pearly, pink, or translucent bump that gradually expands.",
      "A flat, firm, scar-like white or yellowish area with ill-defined borders.",
      "An open sore that oozes or crusts for weeks, appears to partially heal, and then bleeds again.",
    ],
  },
  {
    id: "actinic-keratosis",
    code: "ACK",
    name: "Actinic Keratosis",
    category: "Pre-cancerous Keratinocyte Lesion",
    tier: "Moderate Priority",
    urgencyColor: "#F59E0B",
    urgencyBg: "#FFFBEB",
    badge: "Pre-Cancerous Sun Spot",
    illustrationKey: "ack",
    overview:
      "Actinic Keratosis (AK, also called solar keratosis) is a common pre-cancerous epidermal lesion caused by cumulative lifetime damage from ultraviolet (UV) radiation. AK lesions consist of dysplastic keratinocytes confined to the epidermis. While benign initially, an estimated 5–10% of untreated lesions can progress to invasive Squamous Cell Carcinoma (SCC) over time.",
    commonCharacteristics: [
      "Rough, dry, scaly patch with a distinctive 'sandpaper' texture often felt before it is seen.",
      "Flat to slightly elevated erythematous (pink or red) base with yellowish-white adherent scale.",
      "Can form a hard, projected horn-like keratinized protrusion (cutaneous horn).",
      "Size typically ranges from 2mm to 10mm across.",
      "Predominantly located on chronically sun-exposed areas: scalp, ears, forehead, forearms, and backs of hands.",
    ],
    riskFactors: [
      "Cumulative lifetime sun exposure and outdoor occupational exposure.",
      "Fair complexion, bald scalp, and light eye color.",
      "Age over 50 years; prevalence increases dramatically with each decade of life.",
      "Geographic location with high UV radiation index.",
      "Compromised immune system.",
    ],
    generalAwareness:
      "Because multiple subclinical lesions often surround a visible actinic keratosis (known as 'field cancerization'), dermatologists treat both the individual spot and the surrounding sun-damaged field. Treatments include cryosurgery (liquid nitrogen freezing), topical 5-fluorouracil (5-FU), imiquimod cream, or photodynamic therapy (PDT).",
    whenToSeekAttention: [
      "A rough, sandpaper-like patch that becomes tender, inflamed, or thickened.",
      "A lesion that begins to grow rapidly or develops a hard, firm, nodular base.",
      "An actinic keratosis that ulcerates, cracks, or bleeds.",
      "Development of numerous scaly red patches across the face, scalp, or arms.",
    ],
  },
  {
    id: "benign-keratosis",
    code: "BKL",
    name: "Benign Keratosis",
    category: "Benign Epidermal Lesion",
    tier: "Low Priority",
    urgencyColor: "#10B981",
    urgencyBg: "#E6FBF2",
    badge: "Harmless Epidermal Growth",
    illustrationKey: "bkl",
    overview:
      "Benign Keratosis is a broad clinical category encompassing harmless non-cancerous epidermal lesions, most notably Seborrheic Keratoses (SEK), Solar Lentigines (liver or sun spots), and Lichenoid Keratoses. These growths result from benign keratinocyte proliferation or mature melanocyte activation and have zero malignant potential.",
    commonCharacteristics: [
      "Distinct 'stuck-on' appearance, resembling a drop of melted candle wax or barnacle on the skin.",
      "Color ranges from light tan and beige to dark brown or deep black.",
      "Waxy, greasy, crumbly, or verrucous (wart-like) surface texture.",
      "Well-demarcated circular or oval margins.",
      "Can occur anywhere on the body (frequently on chest, back, shoulders, and face), sparing only palms and soles.",
    ],
    riskFactors: [
      "Advancing age (very common in individuals over 40–50 years).",
      "Genetic inheritance and familial predisposition (often dozens of lesions).",
      "Cumulative sun exposure (particularly for solar lentigines on hands and face).",
    ],
    generalAwareness:
      "Seborrheic keratoses never evolve into skin cancer. However, because their dark, irregular, or crusty appearance can visually mimic melanoma or pigmented basal cell carcinoma to an untrained eye, suspicious lesions should always be confirmed by a dermatologist with dermoscopy. Removal is elective and typically performed with cryosurgery, curettage, or shave removal.",
    whenToSeekAttention: [
      "A spot becomes repeatedly irritated, inflamed, or caught on clothing or jewelry.",
      "A dark growth appears rapidly with irregular borders and color variation.",
      "A lesion begins to ulcerate, bleed, or ooze persistently.",
      "You are uncertain whether a spot is a benign keratosis or an atypical lesion.",
    ],
  },
  {
    id: "dermatofibroma",
    code: "DF",
    name: "Dermatofibroma",
    category: "Benign Fibrohistiocytic Nodule",
    tier: "Low Priority",
    urgencyColor: "#10B981",
    urgencyBg: "#E6FBF2",
    badge: "Firm Benign Dermal Nodule",
    illustrationKey: "df",
    overview:
      "A Dermatofibroma (DF) is a very common, entirely benign fibrous nodule that develops within the deep dermal layer of the skin. Composed of fibroblasts, histiocytes, and collagen fibers, dermatofibromas commonly appear on the lower extremities in young to middle-aged adults. They often arise as a reactive tissue response following a minor insect bite, scratch, or ingrown hair follicle.",
    commonCharacteristics: [
      "Firm, hard, button-like nodule embedded in the skin (feels like a tiny hard pellet under the surface).",
      "Positive 'Dimple Sign' (Fitzpatrick sign): when gently pinched from the sides, the lesion puckers inward rather than protruding outward.",
      "Color ranges from pink, dusky red, and tan to dark brown or greyish-purple.",
      "Small and stable size, typically 3mm to 10mm in diameter.",
      "Often has a central pale or white scar-like center surrounded by a delicate pigment network on dermoscopy.",
    ],
    riskFactors: [
      "Female sex (women are affected significantly more frequently than men).",
      "Age between 20 and 50 years.",
      "History of localized minor skin trauma (bug bites, shaving nicks, thorn pricks).",
      "Multiple eruptive dermatofibromas can rarely be associated with autoimmune disorders (e.g. lupus).",
    ],
    generalAwareness:
      "Dermatofibromas are completely harmless and have no potential to transform into cancer. Once formed, they usually remain unchanged for life. Surgical excision is elective and rarely recommended unless the lesion is painful, itchy, or located where shaving causes repeated bleeding.",
    whenToSeekAttention: [
      "The nodule begins to grow rapidly or expands beyond 1.5 centimeters in diameter.",
      "The lesion bleeds spontaneously, ulcerates, or develops jagged, dark irregular borders.",
      "Pain or severe tenderness develops at the site.",
      "Multiple new firm nodules appear rapidly across the body within a few weeks.",
    ],
  },
  {
    id: "vascular-lesion",
    code: "VASC",
    name: "Vascular Lesion",
    category: "Benign Vascular Proliferation",
    tier: "Low Priority",
    urgencyColor: "#10B981",
    urgencyBg: "#E6FBF2",
    badge: "Benign Vascular Anomaly",
    illustrationKey: "vasc",
    overview:
      "Vascular Lesions encompass a diverse group of benign proliferations and malformations of blood vessels in the upper dermis. Common examples include Cherry Angiomas (Campbell de Morgan spots), Venous Lakes (on sun-damaged lips), Pyogenic Granulomas, and Angiokeratomas. They typically present as vivid red, purple, or deep blue spots and are non-malignant.",
    commonCharacteristics: [
      "Vivid red, violet, purple, or dark blue coloration caused by pooled or circulating red blood cells.",
      "Cherry Angiomas: small, smooth, dome-shaped bright red papules, commonly on the torso.",
      "Venous Lake: soft, compressible dark blue/purple papule on the lower lip or earlobe.",
      "Blanching test: many vascular lesions temporarily fade or blanch when pressed firmly with a clear glass slide (diascopy).",
      "Pyogenic Granuloma: rapidly developing red polypoid nodule that bleeds profusely with minor friction.",
    ],
    riskFactors: [
      "Advancing age (cherry angiomas increase in number with every decade after age 30).",
      "Genetic inheritance and familial tendency to develop angiomas.",
      "Cumulative solar damage (predominant cause for venous lakes on lower lips).",
      "Pregnancy or hormonal surges (often trigger pyogenic granulomas or spider angiomas).",
      "Minor trauma or skin puncture.",
    ],
    generalAwareness:
      "Benign vascular lesions do not become cancerous. However, because dark purple or thrombosed vascular lesions can visually resemble nodular melanoma, dermoscopic inspection (which reveals characteristic red-purple vascular lacunae) is valuable. Elective cosmetic removal can be achieved using pulsed-dye lasers, electrocautery, or cryotherapy.",
    whenToSeekAttention: [
      "A vascular spot bleeds excessively or refuses to stop bleeding with direct pressure.",
      "A red or purple nodule grows rapidly over days or weeks (e.g., suspected pyogenic granuloma).",
      "A dark purple spot becomes hard, ulcerated, or develops black or variegated pigment borders.",
      "A vascular lesion causes ongoing pain, throbbing, or recurrent crusting.",
    ],
  },
];

// ============================================================================
// 2. ABCDE GUIDE: Interactive Visual Criteria
// ============================================================================
export const ABCDE_GUIDE_DATA = [
  {
    letter: "A",
    title: "Asymmetry",
    subtitle: "One half does not mirror the other half",
    accentColor: "#EF4444",
    bgSoft: "#FEF2F2",
    badge: "Letter A",
    explanation:
      "If you draw a line straight through the center of a normal mole, the two halves mirror each other closely in shape, contour, and thickness. In cutaneous melanoma, cell proliferation is disorganized, producing an asymmetrical, unbalanced silhouette.",
    benignCriteria: "Symmetrical: Round, oval, or balanced shape where left and right halves align.",
    atypicalCriteria: "Asymmetrical: Uneven contours, lopsided edges, or one half substantially larger and thicker.",
    selfCheckTip:
      "Imagine folding the lesion in half like a piece of paper. If the borders don't match, have it evaluated with dermoscopy.",
  },
  {
    letter: "B",
    title: "Border",
    subtitle: "Jagged, scalloped, or blurred margins",
    accentColor: "#F59E0B",
    bgSoft: "#FFFBEB",
    badge: "Letter B",
    explanation:
      "Benign moles typically exhibit smooth, crisp, well-demarcated margins separating pigmented skin from surrounding healthy skin. Malignant melanomas grow erratically at the borders, creating edges that are notched, scalloped, jagged, or hazy.",
    benignCriteria: "Smooth & Crisp: Clearly defined border with clean separation from surrounding skin.",
    atypicalCriteria: "Irregular & Scalloped: Notched, jagged edges, or pigment that smudges hazily into adjacent skin.",
    selfCheckTip:
      "Trace the perimeter of the mole with your eyes. A border resembling a ragged, uneven coastline is an early warning sign.",
  },
  {
    letter: "C",
    title: "Color",
    subtitle: "Multiple shades within the same lesion",
    accentColor: "#8B5CF6",
    bgSoft: "#F5F3FF",
    badge: "Letter C",
    explanation:
      "A healthy common mole usually displays a single uniform shade of brown, tan, or flesh color throughout. A lesion with color variegation—displaying combinations of light brown, dark brown, jet black, red, white, or slate-blue—is a hallmark of melanoma.",
    benignCriteria: "Uniform Color: Consistent single shade of brown or tan across the entire surface.",
    atypicalCriteria: "Color Variation: Two or more distinct shades; patchy dark spots, red inflammation, or white areas of regression.",
    selfCheckTip:
      "Watch for 'patriotic' or multicolored moles (red, white, and blue hues). White depigmented patches inside a mole can indicate immune regression.",
  },
  {
    letter: "D",
    title: "Diameter",
    subtitle: "Larger than 6 millimeters across",
    accentColor: "#3B82F6",
    bgSoft: "#EFF6FF",
    badge: "Letter D",
    explanation:
      "Benign nevi typically remain small (under 5–6 millimeters in diameter). Melanomas frequently grow larger than 6 millimeters (roughly the size of a standard wooden pencil eraser) by the time they are noticed.",
    benignCriteria: "Small: Under 6mm in diameter (smaller than a standard pencil eraser).",
    atypicalCriteria: "Expanded: Greater than 6mm across. (Note: early melanomas can occasionally be detected under 6mm).",
    selfCheckTip:
      "Place the eraser of a standard pencil next to the spot. If the lesion is wider than the eraser, consult a doctor for dermoscopy.",
  },
  {
    letter: "E",
    title: "Evolving",
    subtitle: "Any change in size, shape, color, or symptoms",
    accentColor: "#10B981",
    bgSoft: "#E6FBF2",
    badge: "Letter E",
    explanation:
      "Evolution is the single most important clinical criterion for detecting melanoma. Healthy adult moles remain virtually static over decades. Any mole that changes in diameter, shape, surface contour, elevation, or develops new sensations (itching, pain, bleeding) demands prompt evaluation.",
    benignCriteria: "Stable: No noticeable change in size, shape, elevation, or color over months and years.",
    atypicalCriteria: "Evolving: Rapid growth, changing outline, new elevation, or spontaneous bleeding and itching.",
    selfCheckTip:
      "Take baseline photographs with your smartphone once a month under the same lighting. Side-by-side comparison reveals subtle evolution.",
  },
];

// ============================================================================
// 3. IMAGE CAPTURE TUTORIAL: Good vs Poor Examples
// ============================================================================
export const IMAGE_CAPTURE_TUTORIAL_DATA = [
  {
    id: "lighting",
    title: "Lighting & Glare Control",
    icon: "sun",
    summary: "Diffuse natural daylight captures fine pigment networks without obscuring fine clinical details.",
    goodTitle: "Good: Diffuse Natural Daylight",
    goodDesc: "Position yourself facing a bright window. Soft, even daylight illuminates the full lesion without harsh glare.",
    poorTitle: "Poor: Direct Flash / Yellow Lamp",
    poorDesc: "Camera flash creates blinding specular reflections on skin oil. Dim indoor lamps introduce yellow/orange color distortion.",
    proTip: "Turn off artificial yellow ceiling lights and disable direct camera flash unless in complete darkness.",
  },
  {
    id: "focus",
    title: "Camera Focus & Sharpness",
    icon: "focus",
    summary: "Sharp edge resolution allows neural network filters to assess border irregularity accurately.",
    goodTitle: "Good: Sharp Crisp Focus",
    goodDesc: "Tap the screen directly over the lesion. Wait for the camera lens to lock focus before pressing the shutter.",
    poorTitle: "Poor: Motion Blur & Softness",
    poorDesc: "Moving hands or shaky shutter presses cause motion blur, smoothing out micro-textures and irregular margins.",
    proTip: "Rest your elbow on a table or wall to stabilize your smartphone before snapping the photo.",
  },
  {
    id: "distance",
    title: "Distance & Framing",
    icon: "ruler",
    summary: "Maintaining 10 to 15 centimeters (4 to 6 inches) perpendicular distance avoids wide-angle lens distortion.",
    goodTitle: "Good: 10–15 cm Perpendicular",
    goodDesc: "Hold the camera squarely parallel to the skin surface, approximately 10 to 15 cm away, with the spot centered.",
    poorTitle: "Poor: Too Far Away or Too Close",
    poorDesc: "Standing several feet away pixelates the mole on zoom. Holding the lens under 5cm creates optical barrel distortion.",
    proTip: "Never use digital zoom when taking the photo; digital zoom crops and degrades image resolution.",
  },
  {
    id: "shadows",
    title: "Shadows & Obstruction Avoidance",
    icon: "lighting",
    summary: "Keep the lesion completely unobstructed by phone shadows, fingers, hair, or jewelry.",
    goodTitle: "Good: Clear & Unobstructed Skin",
    goodDesc: "Gently clip or smooth back body hair. Position your phone so your hand or device does not cast a shadow over the spot.",
    poorTitle: "Poor: Heavy Shadows & Occlusions",
    poorDesc: "Heavy shadows deceive AI brightness checks. Bandages, body hair, or wet moisturizers hide lesion borders.",
    proTip: "Ensure skin is dry and free of shiny lotions, foundation, or oils immediately prior to photography.",
  },
];

// ============================================================================
// 4. PREVENTION AND SKIN HEALTH: UV Exposure & Daily Defense
// ============================================================================
export const PREVENTION_DATA = {
  heroTitle: "Evidence-Based Sun Protection & Skin Health",
  sunProtection: [
    {
      title: "Broad-Spectrum SPF 30+ Daily",
      desc: "UVA rays penetrate clouds and window glass year-round. Apply a broad-spectrum sunscreen that shields against both UVA (photoaging/DNA damage) and UVB (sunburns) radiation.",
      icon: "spf",
    },
    {
      title: "The 2-Hour Reapplication Rule",
      desc: "Chemical and mineral UV filters degrade under solar ultraviolet radiation and rub off with perspiration. Always reapply every 2 hours, or immediately after swimming or heavy sweating.",
      icon: "clock",
    },
    {
      title: "The 1-Ounce (Shot Glass) Rule",
      desc: "Most people apply only 25–50% of the recommended sunscreen quantity. An adult requires roughly 1 ounce (a full shot glass) to cover exposed body areas, and a nickel-sized dollop for face and neck.",
      icon: "measure",
    },
    {
      title: "UPF 50+ Sun-Protective Clothing",
      desc: "Clothing provides reliable physical shade that doesn't wash away. Choose tightly woven garments labeled UPF 50+ (blocks 98% of UV rays), wide-brimmed hats, and UV400-rated sunglasses.",
      icon: "hat",
    },
  ],
  uvIndexScale: [
    { range: "0 – 2", level: "Low", advice: "Minimal danger. Sunscreen recommended if outside for extended periods.", color: "#10B981" },
    { range: "3 – 5", level: "Moderate", advice: "Protection required. Wear SPF 30+, hat, and seek shade during midday.", color: "#F59E0B" },
    { range: "6 – 7", level: "High", advice: "Protection essential. Reduce sun exposure between 10 AM and 4 PM; wear UPF clothing.", color: "#EA580C" },
    { range: "8 – 10", level: "Very High", advice: "Extra precautions. Skin can burn rapidly; seek shade, wear full protection.", color: "#DC2626" },
    { range: "11+", level: "Extreme", advice: "Maximum danger. Avoid outdoor sun exposure during peak hours; unprotected skin burns in minutes.", color: "#7C3AED" },
  ],
  generalSkinHealth: [
    {
      title: "Skin Barrier Restoration",
      text: "Maintain a healthy stratum corneum using gentle, fragrance-free ceramide moisturizers. A robust lipid barrier protects deeper cellular layers from environmental pollutants and irritants.",
    },
    {
      title: "Monthly ABCDE Self-Exams",
      text: "Set a recurring monthly reminder on your calendar to check all skin surfaces in front of a well-lit full-length mirror, using a hand mirror for your back, scalp, and soles.",
    },
    {
      title: "Avoid Tanning Beds Completely",
      text: "Indoor artificial tanning beds emit intense UVA irradiance up to 10–15 times stronger than midday sun, increasing melanoma risk by 75% when used before age 35.",
    },
    {
      title: "Annual Professional Skin Checks",
      text: "Individuals with fair skin, high mole counts, or a family history of skin cancer should schedule an annual full-body dermoscopic examination with a certified dermatologist.",
    },
  ],
};

// ============================================================================
// 6. UNDERSTANDING DERMAI: AI Classification, Confidence & Grad-CAM
// ============================================================================
export const UNDERSTANDING_DERMAI_DATA = {
  title: "Understanding DermAI Screening Architecture",
  subtitle: "How clinical convolutional neural networks, confidence scores, and Grad-CAM work together",
  sections: [
    {
      title: "1. MobileNetV3 Convolutional Neural Network",
      icon: "brain",
      text: "DermAI leverages a MobileNetV3-Large deep learning neural network optimized for low latency and high accuracy on clinical skin imagery. The model processes spatial features across hierarchical layers, detecting low-level textures (fine lines, pigment networks) and high-level morphology (border symmetry, architectural atypia).",
    },
    {
      title: "2. Top-3 Differential Confidence Scores",
      icon: "chart",
      text: "Instead of delivering a single binary diagnosis, DermAI calculates probability distributions across all learned classes, returning the Top 3 differential candidates. A confidence score (e.g. 88%) represents the model's mathematical feature agreement with patterns in the training dataset (PAD-UFES-20). It indicates pattern match similarity, NOT the clinical probability of malignancy or a diagnostic guarantee.",
    },
    {
      title: "3. Grad-CAM Visual Explainability Heatmaps",
      icon: "heatmap",
      text: "Gradient-weighted Class Activation Mapping (Grad-CAM) computes gradients of the classification score with respect to feature maps in the final convolutional layer. It generates a thermal color heatmap: warm red/yellow zones denote the exact spatial pixels that influenced the model's prediction, while cool blue zones represent background skin ignored by the model. This lets patients and clinicians verify that the AI focused on the lesion rather than surrounding hair or shadows.",
    },
    {
      title: "4. AI Model Scope & Clinical Limitations",
      icon: "alert",
      text: "DermAI is an AI-assisted screening and decision-support tool, not an autonomous medical diagnostic device. It has specific technical limitations: severe camera glare, extreme blur, or rare atypical disease variants can reduce accuracy. AI cannot assess cellular histology or replace clinical dermoscopy and tissue biopsies performed by certified dermatologists.",
    },
  ],
};

// ============================================================================
// 5. INTERACTIVE QUIZ: Questions with Explanations & Rationales
// ============================================================================
export const QUIZ_QUESTIONS = [
  {
    id: 1,
    topic: "Melanoma Awareness",
    question: "What does the letter 'E' stand for in the dermatological ABCDE melanoma screening rule?",
    options: [
      { text: "Evolution (changes in size, shape, color, or elevation)", isCorrect: true, rationale: "Correct! Evolution—any noticeable change over time—is the single most important warning sign of cutaneous melanoma." },
      { text: "Erythema (generalized redness of the surrounding skin)", isCorrect: false, rationale: "Incorrect. While erythema means redness, 'E' in the ABCDE rule specifically designates Evolution (lesion changes over time)." },
      { text: "Elasticity (firmness of the skin when pinched)", isCorrect: false, rationale: "Incorrect. Skin elasticity is evaluated for aging and hydration, not the ABCDE mole criteria." },
      { text: "Epidermis depth measured in millimeters", isCorrect: false, rationale: "Incorrect. Depth is measured via Breslow thickness during histological biopsy, not self-examination." },
    ],
  },
  {
    id: 2,
    topic: "Sun Protection",
    question: "How frequently should broad-spectrum SPF 30+ sunscreen be reapplied during outdoor exposure?",
    options: [
      { text: "At least every 2 hours, or immediately after swimming or heavy sweating", isCorrect: true, rationale: "Correct! Sunscreen active filters degrade under solar ultraviolet radiation and wash off with perspiration." },
      { text: "Only once in the morning before leaving the house", isCorrect: false, rationale: "Incorrect. A single morning application loses protective efficacy after 2 hours in active sunlight." },
      { text: "Every 6 hours regardless of outdoor conditions", isCorrect: false, rationale: "Incorrect. 6 hours leaves skin vulnerable to severe UVB erythema and cumulative UVA DNA damage." },
      { text: "Only when you notice your skin starting to turn pink or warm", isCorrect: false, rationale: "Incorrect. Once skin turns pink, significant cellular UV damage and sunburn have already occurred." },
    ],
  },
  {
    id: 3,
    topic: "Lesion Differentiation",
    question: "Which of the following characteristics is typically seen in a benign Melanocytic Nevus (common mole)?",
    options: [
      { text: "Symmetrical shape, uniform color, and stable borders over time", isCorrect: true, rationale: "Correct! Benign nevi are usually round/oval, uniformly pigmented brown or tan, and stable." },
      { text: "Asymmetrical jagged borders with spontaneous bleeding", isCorrect: false, rationale: "Incorrect. Asymmetric bleeding borders are alarming signs of potential malignancy like melanoma." },
      { text: "A rapidly growing black spot with multi-colored blue and red hues", isCorrect: false, rationale: "Incorrect. Multi-colored rapid growth strongly suggests atypical or malignant lesions." },
      { text: "An ulcerated crusted nodule that fails to heal after 4 weeks", isCorrect: false, rationale: "Incorrect. Non-healing ulcers are classic warning presentations for Basal or Squamous Cell Carcinomas." },
    ],
  },
  {
    id: 4,
    topic: "Photo Capture",
    question: "What is the best camera setup when capturing a skin spot for DermAI screening?",
    options: [
      { text: "Diffused natural daylight, perpendicular angle, sharp focus, 10–15 cm away", isCorrect: true, rationale: "Correct! Even daylight avoids harsh shadows, and 10–15 cm maintains fine edge resolution without optical distortion." },
      { text: "Direct camera flash placed right against the skin surface", isCorrect: false, rationale: "Incorrect. Direct flash creates blinding optical glare that hides subtle pigment networks." },
      { text: "A dim room using 10x digital zoom from several meters away", isCorrect: false, rationale: "Incorrect. Digital zoom causes severe pixelation, noise, and loss of critical clinical micro-textures." },
      { text: "Photographing through a colored lens filter or tinted glass", isCorrect: false, rationale: "Incorrect. Color filters distort true skin pigment tones and confuse AI classification filters." },
    ],
  },
  {
    id: 5,
    topic: "Medical Follow-Up",
    question: "What is the recommended protocol if DermAI reports high confidence for a malignant condition?",
    options: [
      { text: "Schedule an in-person clinical dermoscopy and evaluation with a dermatologist", isCorrect: true, rationale: "Correct! DermAI is an AI screening support tool; definitive diagnosis requires clinical dermoscopy and biopsy." },
      { text: "Self-treat at home using over-the-counter wart removal liquids", isCorrect: false, rationale: "Incorrect. Applying over-the-counter acids to an undiagnosed malignant lesion can cause severe tissue damage and delay care." },
      { text: "Assume the AI is 100% diagnostic and start medication without a doctor", isCorrect: false, rationale: "Incorrect. Never start prescription treatments without formal histopathology and physician consultation." },
      { text: "Ignore the result as long as the lesion does not cause severe pain", isCorrect: false, rationale: "Incorrect. Malignant lesions like early Melanoma or BCC often cause zero initial pain; early detection is vital." },
    ],
  },
  {
    id: 6,
    topic: "Explainable AI (Grad-CAM)",
    question: "What do the warm red/yellow highlighted regions in a Grad-CAM heatmap indicate?",
    options: [
      { text: "Spatial regions in the photo that most influenced the neural network's prediction", isCorrect: true, rationale: "Correct! Grad-CAM highlights where convolutional filters activated most strongly, indicating model attention." },
      { text: "Confirmed surgical excision margins where tumor cells are present", isCorrect: false, rationale: "Incorrect. Grad-CAM is an AI explainability tool, not a histological or surgical margin boundary." },
      { text: "Thermal infrared temperature measurements of the patient's skin", isCorrect: false, rationale: "Incorrect. Grad-CAM heatmaps are computed from network gradients on RGB photos, not thermal cameras." },
      { text: "Blood pressure and vascular flow inside the lesion", isCorrect: false, rationale: "Incorrect. Standard optical photos cannot measure blood flow or blood pressure." },
    ],
  },
  {
    id: 7,
    topic: "UV Index Awareness",
    question: "At what UV Index level does the World Health Organization recommend sun protection?",
    options: [
      { text: "UV Index of 3 or higher", isCorrect: true, rationale: "Correct! When the UV Index reaches 3 (Moderate), solar UV irradiance is strong enough to cause cellular damage and protective measures are advised." },
      { text: "Only when UV Index reaches 8 (Very High)", isCorrect: false, rationale: "Incorrect. Waiting until 8 leaves skin exposed to substantial UV damage during moderate and high intervals." },
      { text: "Only during heatwaves exceeding 40°C", isCorrect: false, rationale: "Incorrect. UV radiation is independent of ambient air temperature; severe UV damage can occur on cold, windy, or cloudy days." },
      { text: "UV Index does not apply to skin health", isCorrect: false, rationale: "Incorrect. The UV Index is the international standard measurement for solar ultraviolet irradiance." },
    ],
  },
  {
    id: 8,
    topic: "Benign Keratosis",
    question: "What is a distinguishing clinical characteristic of a Seborrheic Keratosis?",
    options: [
      { text: "A harmless, waxy or crumbly growth that appears 'stuck-on' the skin", isCorrect: true, rationale: "Correct! Seborrheic keratoses typically feature a characteristic 'stuck-on' waxy or verrucous texture." },
      { text: "A rapidly spreading deep melanoma with lymphatic metastasis", isCorrect: false, rationale: "Incorrect. Seborrheic keratoses are entirely benign epidermal growths with zero malignant potential." },
      { text: "An open sore caused by bacterial infection requiring antibiotics", isCorrect: false, rationale: "Incorrect. Seborrheic keratoses are non-infectious benign keratinocyte proliferations." },
      { text: "A cancerous ulcer that invades muscle and cartilage", isCorrect: false, rationale: "Incorrect. Seborrheic keratoses are non-invasive and superficial." },
    ],
  },
];

// ============================================================================
// TOPIC CARDS WRAPPER: Backwards compatibility for existing views & tests
// ============================================================================
export const EDUCATIONAL_TOPICS = [
  {
    id: "skin-conditions",
    title: "Skin Conditions Library",
    shortTitle: "Conditions Library",
    category: "Diseases",
    badge: "7 Disease Classes",
    readTime: "5 min read",
    summary: "Explore all seven dermatological classes analyzed by DermAI, from benign nevi and vascular spots to malignant melanoma.",
    accentColor: "#7044D4",
    bgSoft: "#F3EDFF",
    illustrationType: "layers",
    highlights: [
      "Malignant: Melanoma, Basal Cell Carcinoma",
      "Pre-cancerous: Actinic Keratosis",
      "Benign: Melanocytic Nevus, Benign Keratosis, Dermatofibroma, Vascular Lesions",
    ],
    sections: [
      {
        heading: "Overview of Supported Clinical Classes",
        content: `DermAI's deep learning screening architecture covers seven primary dermatological categories evaluated during routine clinical screenings. Each condition represents distinct histological and cellular characteristics.`,
      },
      {
        heading: "Malignant Skin Neoplasms (High Priority)",
        bullets: [
          "Melanoma (MEL): Aggressive malignancy of melanocytes. Early surgical excision before deep dermal invasion yields a cure rate exceeding 98%.",
          "Basal Cell Carcinoma (BCC): The most frequent human skin cancer, characterized by pearly papules and telangiectasias. Slow growing but locally destructive.",
        ],
      },
      {
        heading: "Pre-Cancerous & Benign Lesions",
        bullets: [
          "Actinic Keratosis (ACK): Rough sandpaper-like sun damage with potential to evolve into Squamous Cell Carcinoma.",
          "Melanocytic Nevus (NEV): Common benign moles with symmetrical borders and uniform pigmentation.",
          "Benign Keratosis (BKL): Harmless 'stuck-on' epidermal growths including seborrheic keratoses.",
          "Dermatofibroma (DF): Firm button-like benign dermal nodules with a positive dimple sign.",
          "Vascular Lesion (VASC): Harmless collections of blood vessels (cherry angiomas, pyogenic granulomas).",
        ],
      },
      {
        heading: "Clinical pearl",
        pearl: "Skin lesions frequently overlap in visual presentation. Only dermoscopy and histological biopsy provide definitive medical confirmation.",
      },
    ],
  },
  {
    id: "abcde-guide",
    title: "ABCDE Melanoma Awareness Guide",
    shortTitle: "ABCDE Guide",
    category: "Guides",
    badge: "Early Detection Rule",
    readTime: "3 min read",
    summary: "Spot suspicious moles early. Master the dermatological ABCDE criteria to recognize atypical mole changes.",
    accentColor: "#EF4444",
    bgSoft: "#FEF2F2",
    illustrationType: "mole-abcde",
    highlights: [
      "A is for Asymmetry",
      "B is for Border Irregularity",
      "C is for Color Variation",
      "D is for Diameter (> 6mm)",
      "E is for Evolution (Changes over time)",
    ],
    sections: [
      {
        heading: "The ABCDE Screening Framework",
        content: `Developed by dermatologists, the ABCDE criteria are the worldwide gold standard for assessing whether a pigmented skin lesion requires urgent professional evaluation. Conduct a monthly self-exam using a full-length mirror and a hand mirror.`,
      },
      {
        heading: "The 5 Key Criteria",
        bullets: [
          "A — Asymmetry: One half of the spot does not mirror the other half in shape, contour, or thickness.",
          "B — Border: The borders are jagged, scalloped, notched, faded, or poorly defined rather than crisp and smooth.",
          "C — Color: Noticeable shade variation within the same lesion, containing combinations of tan, brown, black, white, red, or blue.",
          "D — Diameter: Lesions larger than 6 millimeters across (roughly the size of a standard pencil eraser).",
          "E — Evolution: Any noticeable progression or change in size, shape, surface elevation, crusting, or new symptoms like bleeding.",
        ],
      },
      {
        heading: "The 'Ugly Duckling' Sign",
        pearl: "A lesion that stands out as distinctly different from all other moles on your body—known as the 'Ugly Duckling' sign—warrants dermatological examination regardless of size.",
      },
    ],
  },
  {
    id: "photo-guide",
    title: "How to Take a Good Skin Photo",
    shortTitle: "Photo Capture Guide",
    category: "Guides",
    badge: "Imaging Best Practices",
    readTime: "3 min read",
    summary: "Ensure high-quality AI analysis with optimal lighting, correct distance, steady focus, and zero glare.",
    accentColor: "#3B82F6",
    bgSoft: "#EFF6FF",
    illustrationType: "camera-focus",
    highlights: [
      "Use diffuse natural daylight (avoid direct camera flash)",
      "Maintain a 10–15 cm perpendicular distance",
      "Ensure sharp focus on lesion margins without motion blur",
    ],
    sections: [
      {
        heading: "Why Image Quality Determines AI Accuracy",
        content: `Deep learning models analyze micro-textures, pigment networks, and subtle margin transitions. Blurry photos, shadows, or blinding camera flashes destroy fine clinical details and degrade classification confidence.`,
      },
      {
        heading: "Step-by-Step Photography Protocol",
        bullets: [
          "1. Lighting: Position yourself near a bright window with diffuse daylight. Avoid harsh direct sun and turn off yellow lamps.",
          "2. Distance: Hold your smartphone camera approximately 10 to 15 centimeters (4 to 6 inches) away from the lesion.",
          "3. Orientation: Keep your camera parallel (perpendicular) to the skin surface, avoiding steep oblique angles.",
          "4. Focus: Tap the screen directly over the lesion until the camera locks sharp focus before pressing shutter.",
          "5. Flash: Keep camera flash OFF unless natural daylight is completely unavailable.",
        ],
      },
      {
        heading: "Common Traps to Avoid",
        pearl: "Avoid applying oils, moisturizers, or foundation immediately before photography, as they create shiny optical glare that confuses neural network edge detection.",
      },
    ],
  },
  {
    id: "prevention-guide",
    title: "Skin Care & Sun Prevention",
    shortTitle: "Sun Care & Prevention",
    category: "Prevention",
    badge: "Daily Sun Defense",
    readTime: "4 min read",
    summary: "Evidence-based strategies to defend against ultraviolet carcinogenesis, photoaging, and barrier depletion.",
    accentColor: "#10B981",
    bgSoft: "#E6FBF2",
    illustrationType: "sunscreen-shield",
    highlights: [
      "Broad-spectrum SPF 30+ UVA/UVB defense daily",
      "Reapplication every 2 hours outdoors",
      "UPF 50+ clothing and wide-brimmed sun protection",
    ],
    sections: [
      {
        heading: "Understanding Ultraviolet Radiation (UVA vs UVB)",
        content: `Ultraviolet A (UVA) rays penetrate deep into the dermis, causing long-term cellular DNA damage and photoaging. Ultraviolet B (UVB) rays cause acute sunburns and direct epidermal DNA thymine-dimer mutations. Both contribute directly to skin cancer.`,
      },
      {
        heading: "Gold Standard Prevention Rules",
        bullets: [
          "Broad-Spectrum SPF: Select a broad-spectrum sunscreen with SPF 30 or higher that protects against both UVA and UVB rays.",
          "Sufficient Application: Adults need approximately 1 ounce (a full shot glass) to cover the body, and a nickel-sized dollop for face and neck.",
          "The 2-Hour Reapplication Rule: Reapply every two hours, or immediately after 40–80 minutes of swimming or sweating.",
          "Peak UV Hours: Seek shade between 10:00 AM and 4:00 PM when solar irradiance peaks. Protect whenever UV Index is 3 or higher.",
          "Physical Barriers: Wear tightly woven clothing with UPF 50+ ratings, UV400 sunglasses, and wide-brimmed hats.",
        ],
      },
      {
        heading: "Daily Hydration & Skin Barrier Care",
        pearl: "A healthy stratum corneum acts as your physical shield against environmental pathogens. Pair gentle ceramides with sunscreen to maintain barrier resilience.",
      },
    ],
  },
  {
    id: "dermatologist-guide",
    title: "When to Visit a Dermatologist",
    shortTitle: "When to See a Doctor",
    category: "Guides",
    badge: "Clinical Triage",
    readTime: "3 min read",
    summary: "Recognize acute red flags, persistent non-healing ulcers, and understand what to expect during a clinical visit.",
    accentColor: "#F59E0B",
    bgSoft: "#FFFBEB",
    illustrationType: "stethoscope-clinic",
    highlights: [
      "Spontaneous bleeding, crusting, or oozing",
      "Non-healing sores lasting more than 4 weeks",
      "Annual full-body dermoscopy for high-risk individuals",
    ],
    sections: [
      {
        heading: "Urgent Red Flag Symptoms",
        content: `While periodic self-checks with DermAI help identify spots of interest, immediate in-person dermatological evaluation is critical whenever you encounter persistent physical symptoms.`,
      },
      {
        heading: "When to Schedule an Appointment Promptly",
        bullets: [
          "Spontaneous Bleeding: A mole or spot that bleeds, oozes, or crusts repeatedly without trauma.",
          "Non-Healing Sore: An ulcerated or raw red patch that fails to heal after 3 to 4 weeks.",
          "Sensory Symptoms: Persistent localized itching, tenderness, stinging, or pain at the site of a lesion.",
          "Rapid Enlargement: Noticeable change in diameter, elevation, or thickness within a few weeks.",
          "Satellite Spots: Pigment spreading from the border of a spot into surrounding skin, or small new dark spots appearing beside an existing lesion.",
        ],
      },
      {
        heading: "What Happens During a Professional Visit?",
        pearl: "A dermatologist examines the lesion with a polarized optical dermatoscope (10x–20x magnification). If features are atypical, a quick in-office shave or punch biopsy under local anesthesia is performed to verify cellular pathology.",
      },
    ],
  },
  {
    id: "ai-predictions",
    title: "Understanding AI Predictions",
    shortTitle: "AI & Grad-CAM Explained",
    category: "Guides",
    badge: "Explainable AI (Grad-CAM)",
    readTime: "4 min read",
    summary: "Demystifying deep learning screening: how MobileNetV3, confidence scores, and Grad-CAM visual heatmaps work.",
    accentColor: "#8B5CF6",
    bgSoft: "#F5F3FF",
    illustrationType: "ai-heatmap",
    highlights: [
      "Top-3 calibrated probability breakdown",
      "Grad-CAM visual attention mapping",
      "AI is clinical triage, not definitive diagnosis",
    ],
    sections: [
      {
        heading: "How DermAI Processes Your Skin Image",
        content: `DermAI uses a MobileNetV3-Large convolutional neural network optimized for clinical dermatology. Trained on dermatological datasets, the model computes feature vectors across thousands of image filters to classify the lesion into one of seven clinical categories.`,
      },
      {
        heading: "Interpreting Top-3 Confidence Scores",
        bullets: [
          "Calibrated Probabilities: Rather than reporting a single binary guess, DermAI provides the top 3 differential predictions with percentage scores.",
          "High vs Moderate Confidence: High confidence indicates strong feature alignment with training data. Moderate scores reflect visual ambiguity where features overlap across classes.",
          "Differential Diagnosis Context: Presenting three probabilities mirrors how clinical dermatologists construct differential diagnoses rather than jumping to conclusions.",
        ],
      },
      {
        heading: "What Grad-CAM Visual Heatmaps Reveal",
        content: `Grad-CAM (Gradient-weighted Class Activation Mapping) highlights the spatial pixels in your photo that most heavily influenced the neural network's decision. Warm red and orange zones indicate high model focus, while cool blue zones represent background skin that was ignored.`,
      },
      {
        heading: "Clinical Disclaimer",
        pearl: "AI predictions are decision-support screening tools. They do not replace histopathological tissue biopsies, dermoscopic examinations, or clinical judgment by board-certified medical practitioners.",
      },
    ],
  },
];
