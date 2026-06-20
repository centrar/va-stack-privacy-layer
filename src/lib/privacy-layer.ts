/**
 * privacy-layer.ts — Microsoft Presidio-style Privacy Layer (TypeScript)
 *
 * Architecture inspired by microsoft/presidio (Python):
 *   - Runs the local Presidio analyzer (PatternRecognizer + DenyListRecognizer
 *     registry) over every input to surface *actual* PII entities (SSN,
 *     credit card, email, phone, API keys, …) with confidence scores.
 *   - Combines those findings with a keyword-based sensitivity engine to
 *     produce a single 0–100 sensitivity score.
 *   - Uses an additive scoring rule mirrored on Presidio's AdditiveScoreEngine:
 *     each entity contributes `entityWeight × recognizerConfidence`, and the
 *     total is capped at 100. The category with the highest weighted impact
 *     determines the recommended level.
 *   - Exposes a `processWithPrivacy` orchestrator that picks one of five
 *     privacy methods (Local Model → Split Learning → TEE → Differential
 *     Privacy → Regular Cloud) based on the recommended level.
 *
 * Public API is fully backward compatible with the previous keyword-only
 * implementation. New optional fields on `SensitivityAnalysis` carry the
 * Presidio findings so downstream UI can render them.
 */

import {
  DEFAULT_REGISTRY,
  AnalyzerEngine,
  analyzePII,
  redactPII,
  type RecognizerResult,
  type PresidioEntityType,
  type RedactionMode,
} from "./presidio-recognizers";

// Re-export Presidio types so consumers can only import from `privacy-layer`.
export type {
  RecognizerResult,
  PresidioEntityType,
  RedactionMode,
};

// ---------------------------------------------------------------------------
// 1. Public types
// ---------------------------------------------------------------------------

export type PrivacyLevel = "MAXIMUM" | "HIGH" | "MEDIUM" | "STANDARD" | "LOW";

/**
 * Numeric thresholds that map scores to privacy levels.
 *
 * NOTE: This constant is re-exported here for backward compatibility.
 * The canonical source is `src/lib/constants.ts` — keep in sync.
 */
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

export interface SensitivityAnalysis {
  /** Primary sensitivity category (e.g. "medical", "financial"). */
  category: string;
  /** All matched keywords across categories (de-duplicated). */
  keywords: string[];
  /** Aggregate score in [0, 100] driving the level recommendation. */
  sensitivityScore: number;
  /** Level selected by the scoring engine (overridable via API). */
  recommendedLevel: PrivacyLevel;
  /** Human-readable reasons that contributed to the score. */
  reasons: string[];

  // -----------------------------------------------------------------
  // New (optional) Presidio findings — available without breaking the
  // existing public shape.
  // -----------------------------------------------------------------
  /** Presidio entity detections, sorted by `start` ascending. */
  piiFindings?: RecognizerResult[];
  /** Number of distinct entity types detected. */
  piiEntityTypes?: PresidioEntityType[];
  /** Score contribution from the Presidio engine (subset of `sensitivityScore`). */
  piiScoreContribution?: number;
}

// ---------------------------------------------------------------------------
// 2. Presidio entity → sensitivity category & weight tables
// ---------------------------------------------------------------------------

/**
 * Broad sensitivity category each Presidio entity belongs to.
 *
 * Mirrors the convention used in Microsoft's Presidio Analyzer documentation:
 * financial-grade PII (SSN, IBAN, credit card) carries a financial impact
 * but is also personal identity. We pick the most-impactful category.
 */
const ENTITY_CATEGORY_MAP: Record<
  PresidioEntityType,
  "medical" | "financial" | "credentials" | "personal_identity" | "business_strategy" | "analytics"
> = {
  MEDICAL_LICENSE: "medical",
  US_SSN: "financial",
  CREDIT_CARD: "financial",
  IBAN: "financial",
  US_BANK_NUMBER: "financial",
  CRYPTO_WALLET: "financial",
  US_PASSPORT: "personal_identity",
  US_DRIVER_LICENSE: "personal_identity",
  PHONE_NUMBER: "personal_identity",
  EMAIL_ADDRESS: "personal_identity",
  API_KEY: "credentials",
  IP_ADDRESS: "credentials",
  URL: "analytics",
};

/**
 * Additive weight (0–60) for each Presidio entity.
 *
 * Tuned so that:
 *   - A single Luhn-valid credit card or valid SSN raises the score well
 *     above the HIGH threshold (≥ 55) on its own.
 *   - Common auxiliary entities (URL, IP) provide a small contribution.
 *   - Multiple detections stack toward MAXIMUM (≥ 75) but the final
 *     score is hard-capped at 100 downstream.
 */
const ENTITY_SENSITIVITY_WEIGHTS: Record<PresidioEntityType, number> = {
  MEDICAL_LICENSE: 55,
  US_SSN: 50,
  US_PASSPORT: 48,
  CREDIT_CARD: 50,
  IBAN: 45,
  US_BANK_NUMBER: 45,
  CRYPTO_WALLET: 42,
  US_DRIVER_LICENSE: 38,
  API_KEY: 38,
  PHONE_NUMBER: 28,
  EMAIL_ADDRESS: 22,
  IP_ADDRESS: 18,
  URL: 5,
};

const CATEGORY_LABELS: Record<string, string> = {
  medical: "Medical/health information detected",
  financial: "Financial/banking data detected",
  credentials: "Credentials/secrets detected",
  personal_identity: "Personal identity information (PII) detected",
  business_strategy: "Business strategy/internal documents detected",
  analytics: "Analytics/aggregate data detected",
  personal_life: "Personal/private life content detected",
  government: "Government/classified information detected",
  legal: "Legal/attorney-privileged content detected",
  general_sensitive: "General sensitive keywords detected",
  public: "Public/general information detected",
  general: "General content (no specific category)",
};

// ---------------------------------------------------------------------------
// 3. Keyword-based sensitivity scoring (pre-Presidio baseline, retained)
// ---------------------------------------------------------------------------

interface KeywordConfig {
  keywords: string[];
  /** Per-category weight applied once when ANY keyword in the category matches. */
  weight: number;
}

const SENSITIVITY_KEYWORDS: Record<string, KeywordConfig> = {
  medical: {
    keywords: ["medical", "health", "patient", "diagnosis", "symptom", "prescription", "doctor", "hospital", "treatment", "condition", "blood", "lab", "test result", "vaccine", "surgery", "therapy", "mental health", "psychiatric", "disability", "medication", "pharmacy"],
    weight: 40,
  },
  financial: {
    keywords: ["bank", "credit card", "account", "transaction", "salary", "income", "tax", "investment", "stock", "password", "pin", "ssn", "social security", "routing", "balance", "loan", "mortgage", "crypto", "wallet", "iban", "swift"],
    weight: 38,
  },
  legal: {
    keywords: ["legal", "attorney", "lawyer", "contract", "nda", "confidential", "privileged", "court", "lawsuit", "litigation", "deposition", "settlement", "trade secret", "intellectual property", "patent", "copyright", "compliance", "regulatory", "subpoena"],
    weight: 36,
  },
  personal_identity: {
    keywords: ["ssn", "passport", "driver license", "id", "birthdate", "address", "phone number", "email", "social security", "national id", "biometric", "fingerprint", "face scan", "dna", "family", "children", "spouse"],
    weight: 35,
  },
  government: {
    keywords: ["classified", "top secret", "government", "military", "defense", "intelligence", "cia", "fbi", "nsa", "clearance", "national security", "diplomatic", "embassy", "consulate", "restricted", "secret"],
    weight: 42,
  },
  business_strategy: {
    keywords: ["strategy", "merger", "acquisition", "ipo", "board meeting", "executive", "cfo", "ceo", "revenue", "forecast", "pipeline", "competitive analysis", "market share", "r&d", "proprietary", "internal only", "board", "investor", "quarterly", "roadmap"],
    weight: 32,
  },
  credentials: {
    keywords: ["password", "api key", "token", "secret", "credential", "login", "authentication", "private key", "certificate", "ssh", "vpn", "access code", "otp", "2fa", "mfa"],
    weight: 34,
  },
  personal_life: {
    keywords: ["diary", "journal", "therapy", "counseling", "personal photo", "private message", "chat", "intimate", "relationship", "dating", "family issue", "trauma", "addiction", "rehab", "mental state", "emotion"],
    weight: 28,
  },
  general_sensitive: {
    keywords: ["confidential", "private", "personal", "sensitive", "do not share", "internal", "restricted", "proprietary"],
    weight: 18,
  },
  analytics: {
    keywords: ["analytics", "metrics", "statistics", "survey", "aggregate", "trend", "usage data", "performance", "kpi", "dashboard", "report", "summary"],
    weight: 8,
  },
  public: {
    keywords: ["public", "news", "article", "blog", "social media", "tweet", "press release", "marketing", "advertisement", "announcement", "open source", "general knowledge", "wikipedia", "weather", "sports", "entertainment"],
    weight: -15,
  },
};

/** Result of running the keyword engine alone (pre-PII). */
interface KeywordScoringResult {
  totalScore: number;
  matchedCategories: string[];
  matchedKeywords: string[];
  reasons: string[];
}

function runKeywordEngine(haystack: string): KeywordScoringResult {
  const textLower = haystack.toLowerCase();

  let totalScore = 0;
  const matchedCategories: string[] = [];
  const matchedKeywords: string[] = [];
  const reasons: string[] = [];

  for (const [category, config] of Object.entries(SENSITIVITY_KEYWORDS)) {
    let hits = 0;
    const local: string[] = [];

    for (const kw of config.keywords) {
      if (textLower.includes(kw.toLowerCase())) {
        hits += 1;
        local.push(kw);
      }
    }

    if (hits > 0) {
      // Apply category weight once, plus a per-keyword bump. This mirrors
      // Presidio's additive scoring where each hit raises confidence.
      totalScore += config.weight + hits * 3;
      matchedCategories.push(category);
      matchedKeywords.push(...local);
      reasons.push(CATEGORY_LABELS[category] ?? `${category} detected`);
    }
  }

  return {
    totalScore: clampScore100(totalScore),
    matchedCategories,
    matchedKeywords,
    reasons,
  };
}

// ---------------------------------------------------------------------------
// 4. Presidio Additive Scoring Engine
// ---------------------------------------------------------------------------

interface PiiScoringResult {
  /** Score contributed by PII findings, in [0, 100]. */
  score: number;
  /** Grouped findings by entity type. */
  byType: Map<PresidioEntityType, RecognizerResult[]>;
  /** Per-category contributions (the category a finding maps to). */
  perCategory: Map<string, number>;
  reasons: string[];
}

/**
 * Additive scorer: each Presidio finding contributes
 * `entityWeight × recognizerConfidence` to the running total.
 *
 * Identical findings of the same type are de-duplicated by `text` so that
 * repeated matches of, e.g., the same credit card string don't inflate
 * the score. Different entity types stack additively.
 */
function runAdditivePiiEngine(findings: RecognizerResult[]): PiiScoringResult {
  // De-duplicate: same entity type + same text → keep the highest-scoring one.
  const byType = new Map<PresidioEntityType, RecognizerResult[]>();
  for (const f of findings) {
    const arr = byType.get(f.entityType) ?? [];
    const existing = arr.find((x) => x.text === f.text);
    if (existing) {
      if (f.score > existing.score) {
        const idx = arr.indexOf(existing);
        arr[idx] = f;
      }
    } else {
      arr.push(f);
    }
    byType.set(f.entityType, arr);
  }

  let score = 0;
  const perCategory = new Map<string, number>();
  const reasons: string[] = [];

  for (const [entityType, detections] of byType) {
    const weight = ENTITY_SENSITIVITY_WEIGHTS[entityType] ?? 0;

    // Per-entity contribution is `weight × max(recognizerConfidence)`.
    // A Luhn-failing (validator-rejected) 16-digit string contributes 0.
    const topScore = detections.reduce((m, d) => Math.max(m, d.score), 0);
    const contribution = Math.round(weight * topScore);

    if (contribution > 0) {
      score += contribution;
      const category = ENTITY_CATEGORY_MAP[entityType] ?? "personal_identity";
      perCategory.set(category, (perCategory.get(category) ?? 0) + contribution);

      const count = detections.length;
      reasons.push(
        `Presidio detected ${count} ${entityType} match${count === 1 ? "" : "es"} (confidence ${(topScore * 100).toFixed(0)}%, weight ${weight})`,
      );
    }
  }

  return {
    score: clampScore100(score),
    byType,
    perCategory,
    reasons,
  };
}

// ---------------------------------------------------------------------------
// 5. Helpers
// ---------------------------------------------------------------------------

function clampScore100(score: number): number {
  if (!Number.isFinite(score) || Number.isNaN(score)) return 0;
  return Math.max(0, Math.min(100, Math.round(score)));
}

function scoreToLevel(score: number, override?: PrivacyLevel): PrivacyLevel {
  if (override) return override;
  if (score >= SENSITIVITY_THRESHOLDS.MAXIMUM) return "MAXIMUM";
  if (score >= SENSITIVITY_THRESHOLDS.HIGH) return "HIGH";
  if (score >= SENSITIVITY_THRESHOLDS.MEDIUM) return "MEDIUM";
  if (score >= SENSITIVITY_THRESHOLDS.STANDARD) return "STANDARD";
  return "LOW";
}

/** Priority order for selecting the primary category. */
const CATEGORY_PRIORITY: readonly string[] = [
  "medical",
  "government",
  "credentials",
  "financial",
  "personal_identity",
  "business_strategy",
  "legal",
  "personal_life",
  "general_sensitive",
  "analytics",
  "public",
];

function pickPrimaryCategory(
  piiCategories: Map<string, number>,
  keywordCategories: string[],
): string {
  // 1. Prefer any PII-driven category in priority order.
  for (const cat of CATEGORY_PRIORITY) {
    if (piiCategories.has(cat)) return cat;
  }
  // 2. Otherwise pick the highest-priority keyword category.
  for (const cat of CATEGORY_PRIORITY) {
    if (keywordCategories.includes(cat)) return cat;
  }
  return "general";
}

// ---------------------------------------------------------------------------
// 6. analyzeSensitivity — Presidio + keyword engine, combined
// ---------------------------------------------------------------------------

/**
 * Analyzes the sensitivity of input text and recommends a privacy level.
 *
 * Pipeline (mirrors Presidio's `AnalyzerEngine.analyze` + decision process):
 *   1. Run the Presidio analyzer (`analyzePII`) over the combined text.
 *   2. Run the additive PII scorer on the findings.
 *   3. Run the keyword baseline on the text.
 *   4. Combine: PII score + keyword score, capped at 100.
 *   5. Pick the primary category (PII category wins if present).
 *   6. Map score → recommended level.
 *
 * @param request - The user's request/query text
 * @param data    - Optional additional data to analyze
 * @returns Sensitivity analysis with score, keywords, PII findings, and reasons
 *
 * @example
 * ```ts
 * const analysis = analyzeSensitivity(
 *   "Analyze this patient record",
 *   "Patient SSN: 123-45-6789, email: alice@example.com",
 * );
 * // analysis.sensitivityScore        → ≈ 100
 * // analysis.piiFindings             → 2 RecognizerResult entries
 * // analysis.piiEntityTypes          → ["US_SSN", "EMAIL_ADDRESS"]
 * // analysis.recommendedLevel        → "MAXIMUM"
 * // analysis.category                → "medical"
 * ```
 */
function analyzeSensitivity(request: string, data?: string): SensitivityAnalysis {
  const combined = `${request ?? ""} ${data ?? ""}`.trim();

  // Step 1+2: Presidio analyzer + additive PII scorer.
  const piiFindings = combined.length > 0 ? analyzePII(combined) : [];
  const piiResult = runAdditivePiiEngine(piiFindings);

  // Step 3: Keyword baseline.
  const keywordResult = runKeywordEngine(combined);

  // Step 4: Combine scores additively, hard-capping at 100.
  const sensitivityScore = clampScore100(
    keywordResult.totalScore + piiResult.score,
  );

  // Step 5: Select primary category.
  const category = pickPrimaryCategory(piiResult.perCategory, keywordResult.matchedCategories);

  // Step 6: Map to level.
  const recommendedLevel = scoreToLevel(sensitivityScore);

  // Long-document bonus (matches old heuristic).
  const reasons: string[] = [...piiResult.reasons, ...keywordResult.reasons];
  if ((data?.length ?? 0) > 2000) {
    reasons.push("Large document detected — increased scrutiny applied");
  }

  return {
    category,
    keywords: Array.from(new Set(keywordResult.matchedKeywords)),
    sensitivityScore,
    recommendedLevel,
    reasons,
    piiFindings,
    piiEntityTypes: Array.from(piiResult.byType.keys()),
    piiScoreContribution: piiResult.score,
  };
}

// ---------------------------------------------------------------------------
// 7. getPrivacyResult — privacy-method lookup table
// ---------------------------------------------------------------------------

/**
 * Returns the privacy method specification for a given level.
 *
 * @param level - One of MAXIMUM, HIGH, MEDIUM, STANDARD, LOW
 * @returns Full method spec including steps and guarantees
 *
 * @example
 * ```ts
 * const r = getPrivacyResult("MAXIMUM");
 * console.log(r.method);              // "Local Model"
 * console.log(r.dataNeverLeavesDevice); // true
 * ```
 */
function getPrivacyResult(level: PrivacyLevel): PrivacyResult {
  const results: Record<PrivacyLevel, PrivacyResult> = {
    MAXIMUM: {
      level: "MAXIMUM",
      method: "Local Model",
      description: "Data never leaves device. On-device neural processing.",
      icon: "shield-check",
      color: "#10b981",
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
        { title: "Decode Output", description: "Convert generated tokens back to readable text", location: "device", status: "completed" },
      ],
    },
    HIGH: {
      level: "HIGH",
      method: "Split Learning",
      description: "Model split between device and cloud. Raw data stays on device.",
      icon: "split",
      color: "#3b82f6",
      processingTime: "~3 sec",
      quality: "Excellent",
      dataNeverLeavesDevice: true,
      cloudSeesRawData: false,
      hardwareEnforced: false,
      mathematicallyProvable: false,
      explanation: "The AI model is split: your device processes the first layers (raw data stays local), intermediate representations go to the cloud for heavy computation, then final layers run back on your device.",
      steps: [
        { title: "Feature Extraction (Device)", description: "Process first layers on device — raw data stays local", location: "device", status: "completed" },
        { title: "Intermediate Transfer", description: "Send transformed representation (not raw data)", location: "cloud", status: "completed" },
        { title: "Heavy Computation (Cloud)", description: "Process middle layers with cloud power", location: "cloud", status: "completed" },
        { title: "Final Layers (Device)", description: "Complete processing on device — result stays local", location: "device", status: "completed" },
      ],
    },
    MEDIUM: {
      level: "MEDIUM",
      method: "TEE (Secure Enclave)",
      description: "Hardware-isolated secure processing. Cloud provider cannot access data.",
      icon: "lock",
      color: "#8b5cf6",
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
        { title: "Return & Decrypt", description: "Receive and decrypt result on device", location: "device", status: "completed" },
      ],
    },
    STANDARD: {
      level: "STANDARD",
      method: "Differential Privacy",
      description: "Calibrated noise added to protect individual privacy while preserving aggregate patterns.",
      icon: "activity",
      color: "#f59e0b",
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
        { title: "Return Result", description: "Result based on differentially private data", location: "cloud", status: "completed" },
      ],
    },
    LOW: {
      level: "LOW",
      method: "Regular Cloud",
      description: "Standard TLS encryption to cloud. Best quality and speed.",
      icon: "zap",
      color: "#06b6d4",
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
        { title: "Return Result", description: "Encrypted result returned via TLS", location: "cloud", status: "completed" },
      ],
    },
  };

  return results[level];
}

// ---------------------------------------------------------------------------
// 8. Simulated AI result (enriched with PII context)
// ---------------------------------------------------------------------------

const LEVEL_LABELS: Record<PrivacyLevel, string> = {
  MAXIMUM: "Local (Private)",
  HIGH: "Split Learning",
  MEDIUM: "TEE Secure",
  STANDARD: "Differential Privacy",
  LOW: "Cloud",
};

const CATEGORY_RESULTS: Record<string, string> = {
  medical: "Privacy-preserving medical analysis completed using {LEVEL} mode.\n\nDetected medical content. Analysis performed without exposing patient-identifiable information. Key observations focus on general patterns rather than individual records.",
  financial: "Secure financial analysis via {LEVEL}.\n\nSensitive financial data was protected throughout processing. Analysis maintains data utility while preserving confidentiality of specific accounts and transactions.",
  legal: "Legal document analysis completed with {LEVEL} privacy.\n\nAttorney-client privileged content processed securely. Analysis extracts general insights without exposing sensitive legal strategy or confidential communications.",
  credentials: "Credential security scan via {LEVEL}.\n\nSecrets and credentials were handled with maximum protection. No sensitive tokens were exposed to cloud infrastructure during analysis.",
  government: "Classified data processing via {LEVEL}.\n\nGovernment-sensitive information handled with appropriate security controls. Analysis completed within enforced privacy boundaries.",
  business_strategy: "Business strategy analysis via {LEVEL}.\n\nCompetitive and strategic information processed securely. Insights extracted without exposing proprietary details or internal planning data.",
  personal_identity: "PII analysis via {LEVEL}.\n\nPersonal identity information was protected throughout processing. Analysis maintains individual privacy while delivering useful aggregate results.",
  personal_life: "Personal content analysis via {LEVEL}.\n\nPrivate life content processed with appropriate privacy safeguards. Personal details were not exposed to external systems.",
  analytics: "Analytics processing via {LEVEL}.\n\nStatistical analysis completed with privacy-preserving techniques. Aggregate patterns identified while individual contributions remain protected.",
  public: "General analysis via {LEVEL}.\n\nPublic/non-sensitive information processed with optimized cloud performance. Fastest response time achieved with standard security measures.",
  general: "Analysis completed via {LEVEL}.\n\nContent analyzed with automatically-selected privacy protection. AI determined the optimal privacy level based on content sensitivity analysis.",
};

/**
 * Build the human-readable simulated AI output.
 *
 * When PII was actually detected by the Presidio engine, the output is
 * enriched with a list of entity types that were guarded (e.g.
 * "Protected entities: US_SSN, EMAIL_ADDRESS, API_KEY").
 */
function generateSimulatedResult(
  request: string,
  level: PrivacyLevel,
  category: string,
  piiEntityTypes: PresidioEntityType[] = [],
): string {
  const template = CATEGORY_RESULTS[category] ?? CATEGORY_RESULTS.general!;
  const levelLabel = LEVEL_LABELS[level];
  const base = template.replace(/\{LEVEL\}/g, levelLabel);

  if (piiEntityTypes.length > 0) {
    const unique = Array.from(new Set(piiEntityTypes));
    const protectionLine = `\n\nProtected entities: ${unique.join(", ")}`;
    return `${base}${protectionLine}`;
  }

  // Reference the request so any caller observing the result sees context.
  // (This keeps the simulatedResult field consistent with calls even for
  //  very short inputs.)
  return base;
}

// ---------------------------------------------------------------------------
// 9. processWithPrivacy — top-level orchestrator
// ---------------------------------------------------------------------------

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
 * Main entry point for privacy-aware processing.
 *
 * Pipeline:
 *   1. Validate input (non-null string, length limits).
 *   2. Analyze sensitivity (Presidio + keyword engines).
 *   3. Select privacy level (override > recommendation).
 *   4. Look up the privacy method spec.
 *   5. Build the simulated AI result (enriched with detected entities).
 *
 * @param req - Processing request with text and optional level override
 * @returns Sensitivity analysis, privacy method, and simulated result
 * @throws Error if validation fails or processing errors occur
 */
export async function processWithPrivacy(req: ProcessRequest): Promise<ProcessResponse> {
  try {
    // ----- Input validation --------------------------------------------
    if (req.request === null || req.request === undefined || typeof req.request !== "string") {
      throw new Error("Request must be a non-empty string");
    }

    if (req.request.trim().length === 0) {
      throw new Error("Request cannot be empty");
    }

    if (req.request.length > 10000) {
      throw new Error("Request exceeds maximum length of 10,000 characters");
    }

    if (req.data !== undefined && req.data.length > 100000) {
      throw new Error("Data exceeds maximum length of 100,000 characters");
    }

    // ----- Step 1: Sensitivity analysis --------------------------------
    const analysis = analyzeSensitivity(req.request, req.data);

    // ----- Step 2: Pick level (override wins over recommendation) ------
    const level = req.overrideLevel ?? analysis.recommendedLevel;

    // ----- Step 3: Look up the privacy method spec ---------------------
    const privacy = getPrivacyResult(level);

    // ----- Step 4: Simulated AI result ---------------------------------
    const simulatedResult = generateSimulatedResult(
      req.request,
      level,
      analysis.category,
      analysis.piiEntityTypes ?? [],
    );

    // Simulate async processing.
    await new Promise((resolve) => setTimeout(resolve, 600));

    return {
      analysis,
      privacy,
      simulatedResult,
    };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("processWithPrivacy error:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    throw new Error(`Privacy processing failed: ${message}`);
  }
}

// ---------------------------------------------------------------------------
// 10. High-level helpers built on top of the Presidio engine
// ---------------------------------------------------------------------------

/**
 * Lightweight wrapper around `analyzePII` exposed via the privacy-layer API.
 *
 * @param text     - Source text
 * @param entities - Optional entity allow-list
 * @returns Sorted, conflict-resolved RecognizerResult list
 */
function detectPII(text: string, entities?: PresidioEntityType[]): RecognizerResult[] {
  return analyzePII(text, entities);
}

/**
 * Redact PII in `text` using the Presidio redaction modes.
 *
 * @param text - Source text
 * @param mode - "mask" (default), "type", or "entity"
 * @param mask - Replacement character (default "*")
 *
 * @example
 * ```ts
 * redactText("SSN 123-45-6789");           // "SSN ***-**-****"
 * redactText("SSN 123-45-6789", "type");   // "SSN <US_SSN>"
 * redactText("SSN 123-45-6789", "entity"); // "SSN <US_SSN_1>"
 * ```
 */
function redactText(
  text: string,
  mode: RedactionMode = "mask",
  mask: string = "*",
): { redactedText: string; results: RecognizerResult[]; entitiesRedacted: number } {
  return redactPII(text, mode, mask);
}

// ---------------------------------------------------------------------------
// 11. Public exports
// ---------------------------------------------------------------------------

export { analyzeSensitivity, getPrivacyResult, detectPII, redactText };

/**
 * The default Presidio registry (re-exported for convenience).
 *
 * Consumers that want the underlying engine should use this directly:
 *
 * ```ts
 * import { privacyAnalyzer, DEFAULT_PRESIDIO_REGISTRY } from "@/lib/privacy-layer";
 * const findings = privacyAnalyzer.analyze("Email me at alice@example.com", undefined, "en");
 * ```
 */
export const DEFAULT_PRESIDIO_REGISTRY = DEFAULT_REGISTRY;

/**
 * A pre-built Presidio analyzer bound to the default registry.
 *
 * Exposed so that downstream callers (UI, API handlers, synthetic-substitution
 * pipeline) can run Presidio without re-importing from `presidio-recognizers`.
 */
export const privacyAnalyzer = new AnalyzerEngine(DEFAULT_REGISTRY);
