export type PrivacyLevel = "MAXIMUM" | "HIGH" | "MEDIUM" | "STANDARD" | "LOW";

export const SENSITIVITY_THRESHOLDS = {
  MAXIMUM: 75,
  HIGH: 55,
  MEDIUM: 35,
  STANDARD: 15,
  LOW: 0,
} as const;

export interface PrivacyResult {
  level: PrivacyLevel;
  method: string;
  description: string;
  icon: string;
  color: string;
  processingTime: string;
  quality: string;
  dataNeverLeavesDevice: boolean;
  cloudSeesRawData: boolean;
  hardwareEnforced: boolean;
  mathematicallyProvable: boolean;
  explanation: string;
  steps: PrivacyStep[];
}

export interface PrivacyStep {
  title: string;
  description: string;
  location: "device" | "cloud" | "secure-enclave";
  status: "completed" | "processing" | "pending";
}

export interface PiiEntity {
  type: string;
  value: string;
  start: number;
  end: number;
  score: number;
}

export interface SensitivityAnalysis {
  category: string;
  keywords: string[];
  piiEntities: PiiEntity[];
  sensitivityScore: number; // 0-100
  recommendedLevel: PrivacyLevel;
  reasons: string[];
}

const SENSITIVITY_KEYWORDS: Record<string, { keywords: string[]; weight: number }> = {
  medical: {
    keywords: ["medical", "health", "patient", "diagnosis", "symptom", "prescription", "doctor", "hospital", "treatment", "condition", "blood", "lab", "test result", "vaccine", "surgery", "therapy", "mental health", "psychiatric", "disability", "medication", "pharmacy"],
    weight: 40
  },
  financial: {
    keywords: ["bank", "account", "transaction", "salary", "income", "tax", "investment", "stock", "password", "pin", "routing", "balance", "loan", "mortgage", "crypto", "wallet", "iban", "swift"],
    weight: 38
  },
  legal: {
    keywords: ["legal", "attorney", "lawyer", "contract", "nda", "confidential", "privileged", "court", "lawsuit", "litigation", "deposition", "settlement", "trade secret", "intellectual property", "patent", "copyright", "compliance", "regulatory", "subpoena"],
    weight: 36
  },
  personal_identity: {
    keywords: ["passport", "driver license", "id", "birthdate", "address", "national id", "biometric", "fingerprint", "face scan", "dna", "family", "children", "spouse"],
    weight: 35
  },
  government: {
    keywords: ["classified", "top secret", "government", "military", "defense", "intelligence", "cia", "fbi", "nsa", "clearance", "national security", "diplomatic", "embassy", "consulate", "restricted", "secret"],
    weight: 42
  },
  business_strategy: {
    keywords: ["strategy", "merger", "acquisition", "ipo", "board meeting", "executive", "cfo", "ceo", "revenue", "forecast", "pipeline", "competitive analysis", "market share", "r&d", "proprietary", "internal only", "board", "investor", "quarterly", "roadmap"],
    weight: 32
  },
  credentials: {
    keywords: ["password", "api key", "token", "secret", "credential", "login", "authentication", "private key", "certificate", "ssh", "vpn", "access code", "otp", "2fa", "mfa"],
    weight: 34
  },
  personal_life: {
    keywords: ["diary", "journal", "therapy", "counseling", "personal photo", "private message", "chat", "intimate", "relationship", "dating", "family issue", "trauma", "addiction", "rehab", "mental state", "emotion"],
    weight: 28
  },
  general_sensitive: {
    keywords: ["confidential", "private", "personal", "sensitive", "do not share", "internal", "restricted", "proprietary"],
    weight: 18
  },
  analytics: {
    keywords: ["analytics", "metrics", "statistics", "survey", "aggregate", "trend", "usage data", "performance", "kpi", "dashboard", "report", "summary"],
    weight: 8
  },
  public: {
    keywords: ["public", "news", "article", "blog", "social media", "tweet", "press release", "marketing", "advertisement", "announcement", "open source", "general knowledge", "wikipedia", "weather", "sports", "entertainment"],
    weight: -15
  }
};

/**
 * Validates a number sequence using the Luhn algorithm.
 * Used primarily for Credit Card validation.
 */
function luhnCheck(num: string): boolean {
  const digits = num.replace(/\D/g, '');
  if (digits.length < 13 || digits.length > 19) return false;
  
  let sum = 0;
  let isEven = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = parseInt(digits.charAt(i), 10);
    if (isEven) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    isEven = !isEven;
  }
  return sum % 10 === 0;
}

/**
 * Analyzes the sensitivity of input text and recommends a privacy level.
 * 
 * Incorporates microsoft/presidio style PII detection architectures
 * alongside traditional weighted keyword matching.
 */
function analyzeSensitivity(request: string, data?: string): SensitivityAnalysis {
  const text = `${request} ${data || ""}`;
  const lowerText = text.toLowerCase();

  let totalScore = 0;
  const matchedCategories: string[] = [];
  const matchedKeywords: string[] = [];
  const reasons: string[] = [];
  const piiEntities: PiiEntity[] = [];

  // --- Presidio-style PII Detection ---
  
  // 1. Email Address Recognizer
  const emailRegex = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g;
  let match;
  while ((match = emailRegex.exec(text)) !== null) {
    piiEntities.push({ type: "EMAIL_ADDRESS", value: match[0], start: match.index, end: match.index + match[0].length, score: 1.0 });
    totalScore += 25; 
  }

  // 2. Phone Number Recognizer (US/Intl basic)
  const phoneRegex = /\b(?:\+?1[-. ]?)?\(?([0-9]{3})\)?[-. ]?([0-9]{3})[-. ]?([0-9]{4})\b/g;
  while ((match = phoneRegex.exec(text)) !== null) {
    piiEntities.push({ type: "PHONE_NUMBER", value: match[0], start: match.index, end: match.index + match[0].length, score: 0.85 });
    totalScore += 20;
  }

  // 3. US SSN Recognizer (with boundary constraints)
  const ssnRegex = /\b(?!000|666)[0-8][0-9]{2}[- ]?(?!00)[0-9]{2}[- ]?(?!0000)[0-9]{4}\b/g;
  while ((match = ssnRegex.exec(text)) !== null) {
    piiEntities.push({ type: "US_SSN", value: match[0], start: match.index, end: match.index + match[0].length, score: 0.95 });
    totalScore += 50; 
  }

  // 4. Credit Card Recognizer (Regex + Luhn checksum validation)
  const ccRegex = /\b(?:\d[ -]*?){13,19}\b/g;
  while ((match = ccRegex.exec(text)) !== null) {
    if (luhnCheck(match[0])) {
      piiEntities.push({ type: "CREDIT_CARD", value: match[0], start: match.index, end: match.index + match[0].length, score: 1.0 });
      totalScore += 60; 
    }
  }

  if (piiEntities.length > 0) {
    const types = Array.from(new Set(piiEntities.map(e => e.type))).join(", ");
    reasons.push(`Detected ${piiEntities.length} PII entity/entities (${types}) via robust pattern matching.`);
    matchedCategories.push("personal_identity");
  }

  // --- Keyword Matching (Fallback & Context) ---
  for (const [category, config] of Object.entries(SENSITIVITY_KEYWORDS)) {
    let categoryMatches = 0;
    const categoryKeywords: string[] = [];
    
    for (const keyword of config.keywords) {
      if (lowerText.includes(keyword.toLowerCase())) {
        categoryMatches++;
        categoryKeywords.push(keyword);
      }
    }
    
    if (categoryMatches > 0) {
      totalScore += config.weight + (categoryMatches * 3);
      if (!matchedCategories.includes(category)) {
        matchedCategories.push(category);
      }
      matchedKeywords.push(...categoryKeywords);
      
      const categoryNames: Record<string, string> = {
        medical: "Medical/health information detected",
        financial: "Financial/banking data detected",
        legal: "Legal/attorney-privileged content detected",
        personal_identity: "Personal identity keywords detected",
        government: "Government/classified information detected",
        business_strategy: "Business strategy/internal documents detected",
        credentials: "Credentials/secrets detected",
        personal_life: "Personal/private life content detected",
        general_sensitive: "General sensitive keywords detected",
        analytics: "Analytics/aggregate data detected",
        public: "Public/general information detected"
      };
      
      // Prevent duplicate reasoning if PII engine already flagged it
      if (!(category === "personal_identity" && piiEntities.length > 0)) {
         reasons.push(categoryNames[category] || `${category} detected`);
      }
    }
  }

  // Length heuristic - longer documents might hide sensitive data
  if ((data?.length || 0) > 2000) {
    totalScore += 5;
    reasons.push("Large document detected - increased scrutiny applied");
  }

  // Cap score
  totalScore = Math.max(0, Math.min(100, totalScore));

  // Determine recommended level using constants
  let recommendedLevel: PrivacyLevel;
  if (totalScore >= SENSITIVITY_THRESHOLDS.MAXIMUM) {
    recommendedLevel = "MAXIMUM";
  } else if (totalScore >= SENSITIVITY_THRESHOLDS.HIGH) {
    recommendedLevel = "HIGH";
  } else if (totalScore >= SENSITIVITY_THRESHOLDS.MEDIUM) {
    recommendedLevel = "MEDIUM";
  } else if (totalScore >= SENSITIVITY_THRESHOLDS.STANDARD) {
    recommendedLevel = "STANDARD";
  } else {
    recommendedLevel = "LOW";
  }

  // Determine primary category
  let primaryCategory = matchedCategories[0] || "general";
  if (matchedCategories.includes("medical") || matchedCategories.includes("government") || piiEntities.length > 0) {
    primaryCategory = matchedCategories.find(c => c === "medical" || c === "government" || c === "personal_identity") || primaryCategory;
  }

  return {
    category: primaryCategory,
    keywords: Array.from(new Set(matchedKeywords)),
    piiEntities,
    sensitivityScore: totalScore,
    recommendedLevel,
    reasons: Array.from(new Set(reasons))
  };
}

/**
 * Gets the privacy method details for a given privacy level.
 */
function getPrivacyResult(level: PrivacyLevel): PrivacyResult {
  const results: Record<PrivacyLevel, PrivacyResult> = {
    MAXIMUM: {
      level: "MAXIMUM",
      method: "Local Model",
      description: "Data never leaves device. On-device neural processing.",
      icon: "shield-check",
      color: "#10b981", // emerald-500
      processingTime: "~5 sec",
      quality: "Good",
      dataNeverLeavesDevice: true,
      cloudSeesRawData: false,
      hardwareEnforced: false,
      mathematicallyProvable: false,
      explanation: "Your data is processed entirely on your device using a local AI model. Nothing is sent to the cloud.",
      steps: [
        { title: "Load llama.cpp Runtime", description: "Initialize llama.cpp (GGUF runtime, ~2MB)", location: "device", status: "completed" },
        { title: "Load Phi-3 Mini Q4", description: "Load quantized model (GGUF, ~1.3GB) into device memory", location: "device", status: "completed" },
        { title: "Tokenize Input", description: "Convert text to tokens via llama.cpp tokenizer", location: "device", status: "completed" },
        { title: "Inference (CPU)", description: "Run forward pass through 32 transformer layers on-device", location: "device", status: "completed" },
        { title: "Decode Output", description: "Convert generated tokens back to readable text", location: "device", status: "completed" }
      ]
    },
    HIGH: {
      level: "HIGH",
      method: "Split Learning",
      description: "Model split between device and cloud. Raw data stays on device.",
      icon: "split",
      color: "#3b82f6", // blue-500
      processingTime: "~3 sec",
      quality: "Excellent",
      dataNeverLeavesDevice: true,
      cloudSeesRawData: false,
      hardwareEnforced: false,
      mathematicallyProvable: false,
      explanation: "The AI model is split: your device processes the first layers (raw data stays local), intermediate representations go to the cloud for heavy computation, then final layers run back on your device.",
      steps: [
        { title: "Feature Extraction (Device)", description: "Process first layers on device - raw data stays local", location: "device", status: "completed" },
        { title: "Intermediate Transfer", description: "Send transformed representation (not raw data)", location: "cloud", status: "completed" },
        { title: "Heavy Computation (Cloud)", description: "Process middle layers with cloud power", location: "cloud", status: "completed" },
        { title: "Final Layers (Device)", description: "Complete processing on device - result stays local", location: "device", status: "completed" }
      ]
    },
    MEDIUM: {
      level: "MEDIUM",
      method: "TEE (Secure Enclave)",
      description: "Hardware-isolated secure processing. Cloud provider cannot access data.",
      icon: "lock",
      color: "#8b5cf6", // violet-500
      processingTime: "~1 sec",
      quality: "Excellent",
      dataNeverLeavesDevice: false,
      cloudSeesRawData: false,
      hardwareEnforced: true,
      mathematicallyProvable: false,
      explanation: "Data is encrypted and sent to a Trusted Execution Environment (TEE) in the cloud. The cloud provider cannot access your data, even with root access. Hardware-enforced isolation.",
      steps: [
        { title: "Encrypt Data", description: "Encrypt with TEE public key on device", location: "device", status: "completed" },
        { title: "Send to Cloud", description: "Encrypted data transmitted securely", location: "cloud", status: "completed" },
        { title: "TEE Decryption", description: "Decrypt inside hardware-isolated enclave", location: "secure-enclave", status: "completed" },
        { title: "Process in Enclave", description: "AI inference inside secure hardware", location: "secure-enclave", status: "completed" },
        { title: "Encrypt Result", description: "Encrypt result before leaving enclave", location: "secure-enclave", status: "completed" },
        { title: "Return & Decrypt", description: "Receive and decrypt result on device", location: "device", status: "completed" }
      ]
    },
    STANDARD: {
      level: "STANDARD",
      method: "Differential Privacy",
      description: "Calibrated noise added to protect individual privacy while preserving aggregate patterns.",
      icon: "activity",
      color: "#f59e0b", // amber-500
      processingTime: "~1 sec",
      quality: "Very Good",
      dataNeverLeavesDevice: false,
      cloudSeesRawData: true,
      hardwareEnforced: false,
      mathematicallyProvable: true,
      explanation: "Calibrated noise is added to your data before sending to the cloud. The noise protects your individual privacy while still allowing accurate aggregate analysis. Mathematically provable privacy guarantees.",
      steps: [
        { title: "Add Noise", description: "Add calibrated statistical noise to data", location: "device", status: "completed" },
        { title: "Send Noisy Data", description: "Transmit perturbed data to cloud", location: "cloud", status: "completed" },
        { title: "Process", description: "AI processes noisy data (patterns preserved)", location: "cloud", status: "completed" },
        { title: "Return Result", description: "Result based on differentially private data", location: "cloud", status: "completed" }
      ]
    },
    LOW: {
      level: "LOW",
      method: "Regular Cloud",
      description: "Standard TLS encryption to cloud. Best quality and speed.",
      icon: "zap",
      color: "#06b6d4", // cyan-500
      processingTime: "~0.5 sec",
      quality: "Best",
      dataNeverLeavesDevice: false,
      cloudSeesRawData: true,
      hardwareEnforced: false,
      mathematicallyProvable: false,
      explanation: "Standard encrypted connection to cloud AI. Best performance and quality. Suitable for public or non-sensitive information.",
      steps: [
        { title: "TLS Encrypt", description: "Encrypt data with TLS for transit", location: "device", status: "completed" },
        { title: "Cloud Processing", description: "Process with full cloud AI model", location: "cloud", status: "completed" },
        { title: "Return Result", description: "Encrypted result returned via TLS", location: "cloud", status: "completed" }
      ]
    }
  };

  return results[level];
}

export interface ProcessRequest {
  request: string;
  data?: string;
  overrideLevel?: PrivacyLevel;
}

export interface ProcessResponse {
  analysis: SensitivityAnalysis;
  privacy: PrivacyResult;
  simulatedResult: string;
}

/**
 * Main function for privacy-aware processing.
 */
export async function processWithPrivacy(req: ProcessRequest): Promise<ProcessResponse> {
  try {
    if (req.request === null || req.request === undefined || typeof req.request !== "string") {
      throw new Error("Request must be a non-empty string");
    }

    if (req.request.trim().length === 0) {
      throw new Error("Request cannot be empty");
    }
    
    if (req.request.length > 10000) {
      throw new Error("Request exceeds maximum length of 10,000 characters");
    }
    
    if (req.data && req.data.length > 100000) {
      throw new Error("Data exceeds maximum length of 100,000 characters");
    }
    
    const analysis = analyzeSensitivity(req.request, req.data);
    const level = req.overrideLevel || analysis.recommendedLevel;
    const privacy = getPrivacyResult(level);
    const simulatedResult = generateSimulatedResult(req.request, level, analysis.category);
    
    await new Promise(resolve => setTimeout(resolve, 600));
    
    return {
      analysis,
      privacy,
      simulatedResult
    };
  } catch (error) {
    console.error("processWithPrivacy error:", error);
    throw new Error(`Privacy processing failed: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}

function generateSimulatedResult(request: string, level: PrivacyLevel, category: string): string {
  const levelLabels: Record<PrivacyLevel, string> = {
    MAXIMUM: "Local (Private)",
    HIGH: "Split Learning",
    MEDIUM: "TEE Secure",
    STANDARD: "Differential Privacy",
    LOW: "Cloud"
  };
  
  const categoryResults: Record<string, string> = {
    medical: `Privacy-preserving medical analysis completed using ${levelLabels[level]} mode.\n\nDetected medical content. Analysis performed without exposing patient-identifiable information. Key observations focus on general patterns rather than individual records.`,
    financial: `Secure financial analysis via ${levelLabels[level]}.\n\nSensitive financial data was protected throughout processing. Analysis maintains data utility while preserving confidentiality of specific accounts and transactions.`,
    legal: `Legal document analysis completed with ${levelLabels[level]} privacy.\n\nAttorney-client privileged content processed securely. Analysis extracts general insights without exposing sensitive legal strategy or confidential communications.`,
    credentials: `Credential security scan via ${levelLabels[level]}.\n\nSecrets and credentials were handled with maximum protection. No sensitive tokens were exposed to cloud infrastructure during analysis.`,
    government: `Classified data processing via ${levelLabels[level]}.\n\nGovernment-sensitive information handled with appropriate security controls. Analysis completed within enforced privacy boundaries.`,
    business_strategy: `Business strategy analysis via ${levelLabels[level]}.\n\nCompetitive and strategic information processed securely. Insights extracted without exposing proprietary details or internal planning data.`,
    personal_identity: `PII analysis via ${levelLabels[level]}.\n\nPersonal identity information was protected throughout processing. Analysis maintains individual privacy while delivering useful aggregate results.`,
    personal_life: `Personal content analysis via ${levelLabels[level]}.\n\nPrivate life content processed with appropriate privacy safeguards. Personal details were not exposed to external systems.`,
    analytics: `Analytics processing via ${levelLabels[level]}.\n\nStatistical analysis completed with privacy-preserving techniques. Aggregate patterns identified while individual contributions remain protected.`,
    public: `General analysis via ${levelLabels[level]}.\n\nPublic/non-sensitive information processed with optimized cloud performance. Fastest response time achieved with standard security measures.`,
    general: `Analysis completed via ${levelLabels[level]}.\n\nContent analyzed with automatically-selected privacy protection. AI determined the optimal privacy level based on content sensitivity analysis.`
  };

  return categoryResults[category] || categoryResults["general"];
}

export { analyzeSensitivity, getPrivacyResult };
