// Plain-language information for the 6 PAD-UFES-20 disease classes

export const DISEASE_INFO = {
  MEL: {
    code: "MEL",
    name: "Melanoma",
    category: "Malignant Neoplasm",
    subtitle: "Malignant skin cancer requiring prompt evaluation.",
    tier: "High Priority",
    urgencyColor: "#EF4444",
    urgencyBg: "#FEF2F2",
    description:
      "Melanoma is a serious form of skin cancer that begins in melanocytes. Early surgical excision is critical for favorable prognosis.",
    recommendedAction: "Urgent dermatological consultation and excisional biopsy evaluation recommended.",
    precautions: [
      "Avoid all sun exposure and tanning beds; protect the lesion from UV radiation.",
      "Do not scratch, rub, or attempt home removal or topical acid treatments.",
      "Schedule an urgent in-person dermatoscopic evaluation and possible biopsy.",
      "Conduct a full-body skin exam to check for other atypical moles.",
    ],
    nextSteps: [
      "Consult a board-certified dermatologist within 1–2 weeks.",
      "Request a dermoscopic exam and discuss whether an excisional biopsy is needed.",
      "Bring this DermAI report and previous comparison photos to your appointment.",
    ],
    questionsForDoctor: [
      "Does this lesion display an atypical pigment network under dermoscopy?",
      "Would you recommend a biopsy or specialized mole mapping for this spot?",
      "How frequently should I schedule full-body skin checks?",
    ],
  },
  BCC: {
    code: "BCC",
    name: "Basal Cell Carcinoma",
    category: "Malignant Neoplasm",
    subtitle: "A common, treatable skin cancer.",
    tier: "High Priority",
    urgencyColor: "#EF4444",
    urgencyBg: "#FEF2F2",
    description:
      "Basal Cell Carcinoma is the most frequent form of skin cancer. It grows slowly and rarely metastasizes, but requires dermatological excision to prevent local tissue destruction.",
    recommendedAction: "Dermatology referral for histological confirmation and surgical excision / cryotherapy.",
    precautions: [
      "Protect from further sun damage using broad-spectrum SPF 50+ sunscreen.",
      "Do not irritate the lesion; avoid squeezing or picking crusted areas.",
      "Keep the area clean and report any non-healing sores or recurrent bleeding.",
    ],
    nextSteps: [
      "Book a dermatological consultation for clinical inspection and diagnosis.",
      "Discuss treatment modalities: Mohs surgery, standard excision, or cryotherapy.",
      "Check your face, neck, and arms for other pearly or translucent papules.",
    ],
    questionsForDoctor: [
      "Is this lesion consistent with basal cell carcinoma on dermoscopy?",
      "What surgical or topical options are best for this anatomical site?",
      "What is the recurrence risk and how should I monitor this site post-treatment?",
    ],
  },
  SCC: {
    code: "SCC",
    name: "Squamous Cell Carcinoma",
    category: "Malignant Neoplasm",
    subtitle: "A common skin cancer arising from squamous cells.",
    tier: "High Priority",
    urgencyColor: "#EF4444",
    urgencyBg: "#FEF2F2",
    description:
      "Squamous Cell Carcinoma is the second most common form of skin cancer. It can develop from actinic keratosis and may metastasize if untreated.",
    recommendedAction: "Prompt clinical consultation and biopsy; excision or topical therapy advised.",
    precautions: [
      "Strict sun avoidance on the affected area; wear protective clothing.",
      "Do not pick at scabs, crusted spots, or firm red nodules.",
      "Seek prompt medical attention if the lesion grows rapidly or becomes painful.",
    ],
    nextSteps: [
      "Schedule a prompt clinical exam with a dermatologist.",
      "Discuss a punch or shave biopsy for definitive histopathology.",
      "Evaluate surrounding skin for actinic keratosis or additional sun damage.",
    ],
    questionsForDoctor: [
      "Does this lesion show features of squamous cell carcinoma or keratoacanthoma?",
      "Is an immediate biopsy indicated?",
      "What is the recommended treatment plan (excision, ED&C, or cryotherapy)?",
    ],
  },
  ACK: {
    code: "ACK",
    name: "Actinic Keratosis",
    category: "Pre-cancerous Lesion",
    subtitle: "Pre-cancerous rough, scaly sun-damaged spot.",
    tier: "Moderate Priority",
    urgencyColor: "#F59E0B",
    urgencyBg: "#FFFBEB",
    description:
      "Actinic Keratosis is an epidermal lesion caused by cumulative ultraviolet radiation damage. Left untreated, a percentage can evolve into Squamous Cell Carcinoma.",
    recommendedAction: "Clinical evaluation for topical therapy (5-FU, imiquimod) or cryotherapy.",
    precautions: [
      "Apply broad-spectrum sunscreen (SPF 30+) daily, even on cloudy days.",
      "Wear wide-brimmed hats and sun-protective clothing outdoors.",
      "Do not attempt to scrape or peel the rough, sandpaper-like scabs.",
    ],
    nextSteps: [
      "Schedule a dermatologist review within 4–6 weeks.",
      "Discuss preventative field therapies (fluorouracil cream, cryosurgery, or PDT).",
      "Perform monthly self-checks for thickening, tenderness, or ulceration.",
    ],
    questionsForDoctor: [
      "Are there signs of progression toward squamous cell carcinoma?",
      "Would cryotherapy or topical prescription field treatment be most effective?",
      "How can I prevent new actinic lesions from forming on sun-exposed areas?",
    ],
  },
  NEV: {
    code: "NEV",
    name: "Melanocytic Nevus",
    category: "Benign Lesion",
    subtitle: "Common mole, usually harmless.",
    tier: "Low Priority",
    urgencyColor: "#10B981",
    urgencyBg: "#E6FBF2",
    description:
      "A common benign collection of melanocytes. Most nevi remain stable throughout life and require no treatment.",
    recommendedAction: "Routine self-observation. Monitor for changes in color, size, or shape.",
    precautions: [
      "Apply sunscreen daily to prevent UV-induced mole atypia.",
      "Avoid scratching or irritating the mole with tight clothing or jewelry.",
      "Take periodic photos to compare against your baseline appearance.",
    ],
    nextSteps: [
      "Conduct a monthly ABCDE self-check (Asymmetry, Border, Color, Diameter, Evolution).",
      "Include this mole during your routine annual dermatological skin exam.",
      "No urgent medical intervention is required unless changes or symptoms develop.",
    ],
    questionsForDoctor: [
      "Does this mole appear regular and benign under dermoscopy?",
      "Is routine annual observation sufficient?",
      "What specific changes should prompt an earlier appointment?",
    ],
  },
  SEK: {
    code: "SEK",
    name: "Seborrheic Keratosis",
    category: "Benign Lesion",
    subtitle: "A harmless, non-cancerous skin growth.",
    tier: "Low Priority",
    urgencyColor: "#10B981",
    urgencyBg: "#E6FBF2",
    description:
      "A very common non-cancerous skin growth that typically appears in older adults. It has no malignant potential.",
    recommendedAction: "Benign growth. Reassurance; removal only if irritated by clothing or cosmetically desired.",
    precautions: [
      "Reassurance: This is a benign growth that does not turn into skin cancer.",
      "Avoid picking or scratching if it feels rough or 'stuck-on'.",
      "Gentle cleansing without harsh physical exfoliants.",
    ],
    nextSteps: [
      "No medical treatment is necessary unless irritated, inflamed, or bleeding.",
      "If desired, consult a dermatologist for benign cryosurgical removal.",
      "Continue regular monthly skin surveillance.",
    ],
    questionsForDoctor: [
      "Can you confirm this is a benign seborrheic keratosis?",
      "If it becomes irritated by clothing, what are safe removal options?",
      "Are there other sun-related spots nearby that need inspection?",
    ],
  },
};

export function getDiseaseDetails(identifier) {
  if (!identifier) {
    return {
      code: "UNKNOWN",
      name: "Unknown Condition",
      category: "Dermatological Finding",
      subtitle: "Skin lesion requiring clinical evaluation.",
      tier: "Moderate Priority",
      urgencyColor: "#6B7280",
      urgencyBg: "#F3F4F6",
      description: "A preliminary lesion classification generated by the DermAI deep learning model.",
      recommendedAction: "Consult a qualified board-certified dermatologist for clinical dermoscopy evaluation.",
      precautions: [
        "Protect from UV exposure using broad-spectrum sunscreen.",
        "Avoid picking, scratching, or irritating the spot.",
        "Consult a healthcare professional for an in-person exam.",
      ],
      nextSteps: [
        "Schedule an evaluation with a board-certified dermatologist.",
        "Bring this DermAI report to your consultation.",
      ],
      questionsForDoctor: [
        "What is the clinical diagnosis of this skin spot?",
        "Do you recommend further examination or biopsy?",
      ],
    };
  }

  // Exact code match
  if (DISEASE_INFO[identifier]) return DISEASE_INFO[identifier];

  // Flexible match by name or code
  const cleanId = String(identifier).toLowerCase().trim();
  for (const item of Object.values(DISEASE_INFO)) {
    if (
      item.code.toLowerCase() === cleanId ||
      item.name.toLowerCase() === cleanId ||
      cleanId.includes(item.name.toLowerCase()) ||
      item.name.toLowerCase().includes(cleanId)
    ) {
      return item;
    }
  }

  // Fallback for "Benign Keratosis" -> SEK
  if (cleanId.includes("keratosis") && cleanId.includes("benign")) {
    return DISEASE_INFO.SEK;
  }

  return {
    code: identifier,
    name: identifier,
    category: "Dermatological Finding",
    subtitle: "Preliminary AI observation requiring clinical context.",
    tier: "Standard Observation",
    urgencyColor: "#7044D4",
    urgencyBg: "#F3EDFF",
    description: "A preliminary lesion classification generated by the DermAI deep learning model.",
    recommendedAction: "Consult a qualified board-certified dermatologist for clinical dermoscopy evaluation.",
    precautions: [
      "Protect from UV exposure using broad-spectrum sunscreen SPF 30+.",
      "Avoid picking, scratching, or irritating the spot.",
      "Monitor for rapid changes in color, size, or shape.",
    ],
    nextSteps: [
      "Schedule a routine skin evaluation with a dermatologist.",
      "Bring this DermAI report to your medical visit.",
    ],
    questionsForDoctor: [
      "Does this lesion display normal pigment patterns under dermoscopy?",
      "Is routine observation appropriate, or is testing indicated?",
    ],
  };
}
