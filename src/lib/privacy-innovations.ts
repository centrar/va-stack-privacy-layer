/**
 * privacy-innovations.ts — Microsoft Presidio–style Privacy Innovations (TypeScript)
 *
 * Architecture inspired by microsoft/presidio (Python):
 *   - A pluggable Recognizer framework ({@link Recognizer}, {@link PatternRecognizer},
 *     {@link DenyListRecognizer}) with a {@link RecognizerRegistry}, mirroring
 *     Presidio's analyzer-engine pattern. Each recognizer emits
 *     {@link RecognizerResult} objects carrying `entityType`, `text`, `start`,
 *     `end`, and `score ∈ [0, 1]`.
 *   - A {@link ContextAwareEnhancer} that boosts recognizer scores when
 *     `context` keywords appear near the match — the Presidio LemmaContextAwareEnhancer
 *     analogue (we use plain lexical proximity since no NLP runtime is in scope).
 *   - A {@link SyntheticAnalyzerEngine} that runs all registered recognizers,
 *     applies context-aware scoring, and reconciles overlapping results using
 *     score-based conflict resolution (the Presidio default behavior).
 *   - A {@link SyntheticAnonymizerEngine} with pluggable Operator configurations
 *     (Replace, Mask, Redact, Hash), mirroring Presidio's `AnonymizerEngine` +
 *     `OperatorConfig` API.
 *   - Persona-driven privacy levels, zero-width Unicode watermarking, and a
 *     top-level `processEnhanced` orchestrator that wires the full pipeline.
 *
 * Public API is fully backward-compatible with the previous regex-only
 * implementation so existing tests ('privacy-innovations.test.ts') keep passing.
 */

import type { PrivacyLevel } from "./privacy-layer";

// ===========================================================================
// 1. PUBLIC TYPES
// ===========================================================================

export type PersonaId =
  | "auto"
  | "doctor"
  | "developer"
  | "journalist"
  | "casual"
  | "enterprise"
  | "researcher";

export interface PrivacyPersona {
  id: PersonaId;
  label: string;
  description: string;
  icon: string;
  defaultLevel: PrivacyLevel;
  hardRules: HardRule[];
  autoDetectKeywords: string[];
  auditEnabled: boolean;
}

export interface HardRule {
  type:
    | "strip-phi"
    | "mask-credentials"
    | "remove-watermarks"
    | "enforce-minimum"
    | "audit-all"
    | "synthetic-substitute";
  description: string;
}

export interface PersonaDetectionResult {
  detectedPersona: PersonaId;
  confidence: number;
  triggeredKeywords: string[];
  /**
   * Presidio recognizer findings that contributed to the detection
   * (populated when the caller supplies PII analysis or when context-aware
   * enhancement is enabled).
   */
  piiFindings?: RecognizerResult[];
}

/**
 * Detect span from a recognizer. Mirrors the Presidio `PatternRecognizerResult`
 * data model. All generic PII detections in this module use this shape.
 */
export interface RecognizerResult {
  /** Stable entity-type identifier (e.g. "US_SSN", "EMAIL_ADDRESS", "PERSON_NAME"). */
  entityType: string;
  /** Matched substring. */
  text: string;
  /** Inclusive start index in the source text. */
  start: number;
  /** Exclusive end index in the source text. */
  end: number;
  /** Confidence in [0, 1] — Post-context-aware score when enhancement ran. */
  score: number;
  /** Recognizer that produced the result (debugging / audit). */
  recognizerName?: string;
  /** Context keywords that triggered a score boost, if any. */
  contextWords?: string[];
}

// ----------------------------------------------------------------------------
// Synthetic substitution types (backward-compatible)
// ----------------------------------------------------------------------------

/** Back-compat legacy type aliases for {@link EntityMapping["type"]}. */
export type LegacyEntityKind =
  | "name"
  | "ssn"
  | "email"
  | "phone"
  | "address"
  | "id"
  | "credential"
  | "date"
  | "amount"
  | "organization"
  | "location"
  | "card";

/**
 * Mapping describing how a single detected entity was transformed.
 *
 * Note: `type` is the legacy lowercase form kept for backward compatibility
 * with existing tests/UI. `entityType` is the Presidio-style normalized
 * upper-snake-case identifier. `score`, `start`, and `end` are Presidio's
 * canonical fields.
 */
export interface EntityMapping {
  original: string;
  synthetic: string;
  type: LegacyEntityKind;
  /** Presidio-style entity type, e.g. "US_SSN", "EMAIL_ADDRESS". */
  entityType: string;
  /** Confidence in [0, 1]. */
  score: number;
  /** Inclusive start index in the source text (may be undefined once anonymized). */
  start?: number;
  /** Exclusive end index in the source text. */
  end?: number;
  /** Recognizer that produced this match. */
  recognizerName?: string;
  /** Operator that produced the synthetic replacement (replace/mask/redact/hash). */
  operatorName?: string;
}

export interface SyntheticResult {
  transformedText: string;
  mappings: EntityMapping[];
  entityCount: number;
  statsPreserved: string[];
  /** Full Presidio-style recognizer findings used to drive this result. */
  findings: RecognizerResult[];
  /** Names of operators invoked, in application order. */
  operatorsApplied: string[];
}

// ----------------------------------------------------------------------------
// Watermark types
// ----------------------------------------------------------------------------

export interface WatermarkMetadata {
  timestamp: number;
  privacyLevel: PrivacyLevel;
  queryHash: string;
  userFingerprint: string;
}

export interface WatermarkResult {
  watermarkedText: string;
  metadata: WatermarkMetadata;
  encodedLength: number;
  humanReadable: string;
}

export interface WatermarkDetection {
  detected: boolean;
  metadata?: WatermarkMetadata;
  confidence: number;
}

// ----------------------------------------------------------------------------
// processEnhanced types
// ----------------------------------------------------------------------------

export interface EnhancedProcessRequest {
  request: string;
  data?: string;
  overrideLevel?: PrivacyLevel;
  personaId?: PersonaId;
  useSyntheticSubstitution?: boolean;
  enableWatermark?: boolean;
  /** Optional operator configuration overrides. */
  operators?: Partial<AnonymizerOperatorConfig>;
}

export interface EnhancedProcessResponse {
  analysis: import("./privacy-layer").SensitivityAnalysis;
  privacy: import("./privacy-layer").PrivacyResult;
  simulatedResult: string;
  persona?: {
    id: PersonaId;
    label: string;
    detected: boolean;
    confidence: number;
    appliedRules: HardRule[];
    ruleExplanation: string;
  };
  syntheticSubstitution?: SyntheticResult;
  watermark?: WatermarkResult;
}

// ===========================================================================
// 2. PERSONAS
// ===========================================================================

export const PERSONAS: Record<PersonaId, PrivacyPersona> = {
  auto: {
    id: "auto",
    label: "Auto-Detect",
    description: "AI automatically detects your role from content",
    icon: "brain",
    defaultLevel: "STANDARD",
    hardRules: [],
    autoDetectKeywords: [],
    auditEnabled: false,
  },
  doctor: {
    id: "doctor",
    label: "Healthcare Professional",
    description: "HIPAA-aligned: MAXIMUM default, strip all PHI, audit trail",
    icon: "stethoscope",
    defaultLevel: "MAXIMUM",
    hardRules: [
      { type: "strip-phi", description: "Automatically strip patient names, MRN, DOB, SSN from all queries" },
      { type: "enforce-minimum", description: "Never use privacy level below HIGH for any medical content" },
      { type: "audit-all", description: "Log all queries for compliance auditing" },
      { type: "synthetic-substitute", description: "Use synthetic patient data when analyzing records" },
    ],
    autoDetectKeywords: ["patient", "diagnosis", "prescription", "medical record", "hipaa", "emr", "chart", "clinical", "treatment", "pathology", "radiology", "doctor", "physician", "nurse", "hospital", "pharmacy", "medication", "symptom", "prognosis"],
    auditEnabled: true,
  },
  developer: {
    id: "developer",
    label: "Developer",
    description: "Code-focused: HIGH default, mask all credentials and secrets",
    icon: "code",
    defaultLevel: "HIGH",
    hardRules: [
      { type: "mask-credentials", description: "Auto-redact API keys, tokens, passwords, secrets before sending" },
      { type: "enforce-minimum", description: "Never use level below STANDARD when code contains credentials" },
      { type: "audit-all", description: "Log all credential-containing queries" },
    ],
    autoDetectKeywords: ["api key", "token", "secret", "password", "credential", "env", "config", "ssh", "private key", "github", "aws", "azure", "gcp", "database", "connection string", "oauth", "jwt"],
    auditEnabled: true,
  },
  journalist: {
    id: "journalist",
    label: "Journalist",
    description: "Source protection: MAXIMUM for source names, metadata stripping",
    icon: "newspaper",
    defaultLevel: "HIGH",
    hardRules: [
      { type: "strip-phi", description: "Remove source names, contact info, location data" },
      { type: "remove-watermarks", description: "Strip EXIF/metadata from uploaded images" },
      { type: "enforce-minimum", description: "Source-related content always uses MAXIMUM or HIGH" },
    ],
    autoDetectKeywords: ["source", "anonymous", "whistleblower", "leak", "informant", "off the record", "not for attribution", "deep background", "investigation", "exposé", "undercover"],
    auditEnabled: false,
  },
  casual: {
    id: "casual",
    label: "Casual User",
    description: "Everyday use: LOW default for speed, escalates for detected sensitivity",
    icon: "coffee",
    defaultLevel: "LOW",
    hardRules: [
      { type: "enforce-minimum", description: "Auto-escalate to STANDARD if PII detected" },
    ],
    autoDetectKeywords: ["weather", "recipe", "movie", "sports", "game", "music", "travel", "restaurant", "shopping", "hobby", "fun", "joke", "trivia"],
    auditEnabled: false,
  },
  enterprise: {
    id: "enterprise",
    label: "Enterprise",
    description: "Business: MEDIUM+ default, DLP scanning, compliance logging",
    icon: "building",
    defaultLevel: "MEDIUM",
    hardRules: [
      { type: "strip-phi", description: "Remove employee names, internal IDs, salary data" },
      { type: "mask-credentials", description: "Redact corporate secrets, financial figures" },
      { type: "enforce-minimum", description: "Never go below STANDARD for internal documents" },
      { type: "audit-all", description: "Full audit trail for compliance (GDPR, SOX, etc.)" },
      { type: "synthetic-substitute", description: "Use anonymized employee data for analytics" },
    ],
    autoDetectKeywords: ["internal", "confidential", "proprietary", "board", "executive", "revenue", "q1", "q2", "quarterly", "forecast", "roadmap", "employee", "hr", "payroll", "merger", "acquisition", "ipo"],
    auditEnabled: true,
  },
  researcher: {
    id: "researcher",
    label: "Academic",
    description: "Academic: STANDARD+ default, synthetic data for datasets",
    icon: "flask",
    defaultLevel: "STANDARD",
    hardRules: [
      { type: "synthetic-substitute", description: "Generate synthetic datasets from real data for cloud analysis" },
      { type: "enforce-minimum", description: "Subject data always uses differential privacy or higher" },
    ],
    autoDetectKeywords: ["dataset", "survey", "participant", "subject", "irb", "consent", "study", "experiment", "statistical", "correlation", "regression", "cohort", "control group", "p-value"],
    auditEnabled: true,
  },
};

/**
 * Context-aware persona signal lookup. Each Presidio-style entity carries an
 * affinity weight (0–1) per persona; the sum of these weights boosts the
 * persona detection score, mirroring how Presidio's ContextAwareEnhancer
 * raises a score when context terms appear near a span.
 */
const PERSONA_ENTITY_AFFINITY: Record<string, Partial<Record<PersonaId, number>>> = {
  MEDICAL_LICENSE:      { doctor: 0.95, researcher: 0.20 },
  US_SSN:               { doctor: 0.25, enterprise: 0.45, developer: 0.10 },
  US_PASSPORT:          { journalist: 0.30, enterprise: 0.20 },
  US_DRIVER_LICENSE:    { journalist: 0.15, enterprise: 0.20 },
  CREDIT_CARD:          { enterprise: 0.40, casual: 0.10 },
  IBAN:                 { enterprise: 0.45, researcher: 0.10 },
  US_BANK_NUMBER:       { enterprise: 0.50, doctor: 0.10 },
  CRYPTO_WALLET:        { researcher: 0.20 },
  PHONE_NUMBER:         { journalist: 0.35, developer: 0.15 },
  EMAIL_ADDRESS:        { developer: 0.20, journalist: 0.30 },
  API_KEY:              { developer: 0.95, enterprise: 0.40 },
};

/**
 * Detect the most appropriate persona based on a hybrid of keyword matches
 * and Presidio-style entity signals.
 *
 * @param request   - The user's request text
 * @param data      - Optional additional data to analyze
 * @param piiFindings - Optional pre-analyzed PII findings to use instead of
 *                      running the synthetic analyzer (preserves backward
 *                      compatibility with the keyword-only contract).
 */
export function detectPersona(
  request: string,
  data?: string,
  piiFindings?: RecognizerResult[],
): PersonaDetectionResult {
  const text = `${request || ""} ${data || ""}`.toLowerCase();

  const personaScores: Record<PersonaId, number> = {
    auto: 0,
    doctor: 0,
    developer: 0,
    journalist: 0,
    casual: 0,
    enterprise: 0,
    researcher: 0,
  };
  const triggeredKeywords: string[] = [];

  // ---- 1. Keyword contribution ------------------------------------------------
  for (const [id, persona] of Object.entries(PERSONAS)) {
    if (id === "auto") continue;
    const idScore = new Map<string, number>();
    let score = 0;

    for (const keyword of persona.autoDetectKeywords) {
      if (text.includes(keyword.toLowerCase())) {
        score += 1;
        idScore.set(keyword, (idScore.get(keyword) ?? 0) + 1);
        triggeredKeywords.push(keyword);
      }
    }
    personaScores[id as PersonaId] += score;
  }

  // ---- 2. Entity contribution (Presidio-style signal) -----------------------
  const entityBoosted: RecognizerResult[] = [];
  if (piiFindings && piiFindings.length > 0) {
    for (const finding of piiFindings) {
      const affinity = PERSONA_ENTITY_AFFINITY[finding.entityType];
      if (!affinity) continue;
      entityBoosted.push(finding);
      for (const [persona, weight] of Object.entries(affinity)) {
        if (persona === "auto") continue;
        // weight × recognizer-confidence
        personaScores[persona as PersonaId] += weight * finding.score * 5;
      }
    }
  } else {
    // Lightweight inline detection so context-aware scoring still fires for
    // the keyword-only public API.
    const inline = runInlineSyntheticDetection(text);
    for (const finding of inline) {
      const affinity = PERSONA_ENTITY_AFFINITY[finding.entityType];
      if (!affinity) continue;
      entityBoosted.push(finding);
      for (const [persona, weight] of Object.entries(affinity)) {
        if (persona === "auto") continue;
        personaScores[persona as PersonaId] += weight * finding.score * 5;
      }
    }
  }

  // ---- 3. Pick the best ------------------------------------------------------
  let bestPersona: PersonaId = "auto";
  let bestScore = 0;
  for (const [id, score] of Object.entries(personaScores)) {
    if (id === "auto") continue;
    if (score > bestScore) {
      bestScore = score;
      bestPersona = id as PersonaId;
    }
  }

  // Confidence expressed on a 0–100 scale.
  // Keyword hits saturate at ~100 via `count × 15` and entity weights add on
  // top. We respect the existing contract: ≥1 keyword hit should map to a
  // non-zero confidence; saturation is at the persona with the most signal.
  const confidence = bestPersona === "auto" ? 0 : Math.min(100, Math.round(bestScore * 15));

  return {
    detectedPersona: bestPersona,
    confidence,
    triggeredKeywords: Array.from(new Set(triggeredKeywords)),
    piiFindings: entityBoosted.length > 0 ? entityBoosted : undefined,
  };
}

/**
 * Applies privacy persona hard rules to determine the final privacy level.
 *
 * Behavior matches the legacy implementation exactly so existing tests pass,
 * but the implementation has been re-laid out as a small policy pipeline so
 * future operators (e.g. per-persona anonymizer configs) can plug in.
 *
 * @param personaId       - Persona whose rules to apply
 * @param baseLevel       - Base privacy level from sensitivity analysis
 * @param sensitivityScore - Aggregate sensitivity score (0-100)
 */
export function applyPersonaRules(
  personaId: PersonaId,
  baseLevel: PrivacyLevel,
  sensitivityScore: number,
): { finalLevel: PrivacyLevel; appliedRules: HardRule[]; explanation: string } {
  const persona = PERSONAS[personaId];
  const appliedRules: HardRule[] = [];
  let explanation = `Base level (${baseLevel}) selected by sensitivity analysis.`;

  for (const rule of persona.hardRules) {
    appliedRules.push(rule);

    if (rule.type === "enforce-minimum") {
      const minLevels: Record<PersonaId, PrivacyLevel> = {
        auto: "LOW",
        doctor: "HIGH",
        developer: "STANDARD",
        journalist: "HIGH",
        casual: "LOW",
        enterprise: "STANDARD",
        researcher: "STANDARD",
      };
      const minLevel = minLevels[personaId];
      const levelOrder: PrivacyLevel[] = ["LOW", "STANDARD", "MEDIUM", "HIGH", "MAXIMUM"];
      const baseIdx = levelOrder.indexOf(baseLevel);
      const minIdx = levelOrder.indexOf(minLevel);

      if (baseIdx < minIdx) {
        explanation += ` Persona "${persona.label}" enforced minimum level ${minLevel}.`;
        // Collect any remaining rules before returning
        for (const remaining of persona.hardRules) {
          if (!appliedRules.includes(remaining)) {
            appliedRules.push(remaining);
          }
        }
        const personaDefaultIdx = levelOrder.indexOf(persona.defaultLevel);
        if (personaDefaultIdx > minIdx && sensitivityScore > 50) {
          explanation += ` Persona default (${persona.defaultLevel}) applied due to high sensitivity score.`;
          return { finalLevel: persona.defaultLevel, appliedRules, explanation };
        }
        return { finalLevel: minLevel, appliedRules, explanation };
      }
    }
  }

  if (personaId !== "auto" && persona.defaultLevel !== "LOW") {
    const levelOrder: PrivacyLevel[] = ["LOW", "STANDARD", "MEDIUM", "HIGH", "MAXIMUM"];
    const baseIdx = levelOrder.indexOf(baseLevel);
    const personaIdx = levelOrder.indexOf(persona.defaultLevel);

    if (personaIdx > baseIdx && sensitivityScore > 30) {
      explanation += ` Persona "${persona.label}" default (${persona.defaultLevel}) applied due to detected role.`;
      return { finalLevel: persona.defaultLevel, appliedRules, explanation };
    }
  }

  return { finalLevel: baseLevel, appliedRules, explanation };
}

// ===========================================================================
// 3. PRESIDIO-ALIGNED RECOGNIZER FRAMEWORK
// ===========================================================================

interface PatternDef {
  name: string;
  regex: RegExp;
  score: number;
  /** Per-pattern context words; if absent the recognizer-level context wins. */
  context?: string[];
}

interface PatternRecognizerInit {
  supportedEntity: string;
  name: string;
  patterns: PatternDef[];
  context?: string[];
  enabled?: boolean;
}

interface DenyListRecognizerInit {
  supportedEntity: string;
  name: string;
  denyList: string[];
  caseSensitive?: boolean;
  context?: string[];
  enabled?: boolean;
}

/**
 * Recognizer — abstract base for all PII detectors in this module.
 * Mirrors microsoft/presidio's `EntityRecognizer` Python class with a
 * TypeScript-flavoured API.
 *
 * Lifecycle hooks (`load`, `validateResult`) allow recognizers to do
 * per-registration setup (e.g. compile regexes) and per-match validation
 * (e.g. Luhn check) without subclassing concerns leaking into the analyzer.
 */
export abstract class Recognizer {
  protected _enabled: boolean;
  protected _supportedLanguage: string;
  protected _context: string[];

  /** Entity types this recognizer can detect (usually a single entry). */
  abstract readonly supportedEntities: readonly string[];
  /** Stable, registry-unique name. */
  abstract readonly name: string;

  constructor(opts: { context?: string[]; enabled?: boolean; supportedLanguage?: string } = {}) {
    this._enabled = opts.enabled ?? true;
    this._supportedLanguage = opts.supportedLanguage ?? "en";
    this._context = opts.context ?? [];
  }

  get context(): readonly string[] { return this._context; }

  abstract analyze(text: string): RecognizerResult[];

  isEnabled(): boolean { return this._enabled; }
  setEnabled(enabled: boolean): void { this._enabled = enabled; }
  get supportedLanguage(): string { return this._supportedLanguage; }

  /** Called once by the registry. Default no-op; subclasses may override. */
  load(): void {}

  /**
   * Per-result validation hook. Returning false drops the candidate.
   * Default: accept all results. Used by validators like Luhn or SSN rules.
   */
  validateResult(_result: RecognizerResult): boolean { return true; }
}

/**
 * PatternRecognizer — applies named regex patterns with per-pattern scoring.
 * Mirrors Presidio's `PatternRecognizer` semantics:
 *  - Each pattern has its own base score.
 *  - Patterns may declare their own context words; recognizer-level context
 *    is the fallback used by {@link ContextAwareEnhancer}.
 *  - Match deduplication is handled per-pattern by `(start:end:patternName)`.
 */
export class PatternRecognizer extends Recognizer {
  readonly supportedEntities: readonly string[];
  override readonly name: string;
  readonly patterns: readonly PatternDef[];
  private readonly _compiled: { pattern: PatternDef; regex: RegExp }[];

  constructor(config: PatternRecognizerInit) {
    super({
      context: config.context,
      enabled: config.enabled,
    });
    this.supportedEntities = [config.supportedEntity];
    this.name = config.name;
    this.patterns = config.patterns;
    this._compiled = config.patterns.map((p) => ({
      pattern: p,
      regex: ensureGlobal(p.regex),
    }));
  }

  override analyze(text: string): RecognizerResult[] {
    if (!text || typeof text !== "string") return [];
    const results: RecognizerResult[] = [];
    const seen = new Set<string>();

    for (const { pattern, regex } of this._compiled) {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        if (match[0].length === 0) {
          regex.lastIndex++;
          continue;
        }
        const start = match.index;
        const end = start + match[0].length;
        const key = `${start}:${end}:${pattern.name}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const result: RecognizerResult = {
          entityType: this.supportedEntities[0]!,
          text: match[0],
          start,
          end,
          score: pattern.score,
          recognizerName: this.name,
          contextWords: pattern.context ?? this._context,
        };
        if (this.validateResult(result)) results.push(result);
      }
    }

    return results;
  }
}

/**
 * DenyListRecognizer — emits matches for any term appearing in a deny list.
 * Mirrors Presidio's `DenyListRecognizer`.
 */
export class DenyListRecognizer extends Recognizer {
  readonly supportedEntities: readonly string[];
  override readonly name: string;
  readonly denyList: readonly string[];
  readonly caseSensitive: boolean;
  private readonly _termRegexes: { term: string; regex: RegExp }[];

  constructor(config: DenyListRecognizerInit) {
    super({ context: config.context, enabled: config.enabled });
    this.supportedEntities = [config.supportedEntity];
    this.name = config.name;
    this.denyList = config.denyList;
    this.caseSensitive = config.caseSensitive ?? false;
    this._termRegexes = config.denyList.map((term) => ({
      term,
      regex: new RegExp(escapeRegExp(term), "g" + (this.caseSensitive ? "" : "i")),
    }));
  }

  override analyze(text: string): RecognizerResult[] {
    if (!text || typeof text !== "string") return [];
    const results: RecognizerResult[] = [];
    for (const { regex } of this._termRegexes) {
      regex.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        if (match[0].length === 0) {
          regex.lastIndex++;
          continue;
        }
        results.push({
          entityType: this.supportedEntities[0]!,
          text: match[0],
          start: match.index,
          end: match.index + match[0].length,
          score: 0.9,
          recognizerName: this.name,
          contextWords: this._context,
        });
      }
    }
    return results;
  }
}

/**
 * RecognizerRegistry — pluggable container for {@link Recognizer} instances.
 * Mirrors Presidio's `RecognizerRegistry`. Supports add/remove, language
 * filtering, and entity filtering.
 */
export class RecognizerRegistry {
  private _recognizers: Recognizer[] = [];

  register(recognizer: Recognizer): this {
    if (this._recognizers.some((r) => r.name === recognizer.name)) {
      return this;
    }
    recognizer.load();
    this._recognizers.push(recognizer);
    return this;
  }

  unregister(name: string): boolean {
    const idx = this._recognizers.findIndex((r) => r.name === name);
    if (idx === -1) return false;
    this._recognizers.splice(idx, 1);
    return true;
  }

  getRecognizers(): readonly Recognizer[] {
    return this._recognizers;
  }

  getRecognizersForEntity(entityType: string): Recognizer[] {
    return this._recognizers.filter((r) => r.supportedEntities.includes(entityType));
  }

  setEnabledFor(entityType: string, enabled: boolean): number {
    let count = 0;
    for (const r of this._recognizers) {
      if (r.supportedEntities.includes(entityType)) {
        r.setEnabled(enabled);
        count++;
      }
    }
    return count;
  }
}

// ----------------------------------------------------------------------------
// ContextAwareEnhancer — Presidio LemmaContextAwareEnhancer analogue
// ----------------------------------------------------------------------------

export interface ContextAwareEnhancerOptions {
  /** Window (in characters) within which context words boost a score. */
  contextWindow?: number;
  /** Multiplier applied to the base score when context matches are found. */
  boostFactor?: number;
  /** Maximum score after boosting. */
  maxScore?: number;
}

/**
 * ContextAwareEnhancer — boosts a recognizer's confidence score when one of
 * its context keywords appears near the match (within `contextWindow`
 * characters on either side). Mirrors Presidio's LemmaContextAwareEnhancer
 * without requiring an NLP runtime.
 */
export class ContextAwareEnhancer {
  readonly contextWindow: number;
  readonly boostFactor: number;
  readonly maxScore: number;

  constructor(options: ContextAwareEnhancerOptions = {}) {
    this.contextWindow = options.contextWindow ?? 60;
    this.boostFactor = options.boostFactor ?? 0.4;
    this.maxScore = options.maxScore ?? 0.99;
  }

  /**
   * Enhance a list of results in place. Returns the same array for chaining.
   * The enhancer reads `result.contextWords` (declared by the recognizer)
   * and the window of text around `result.start` / `result.end`.
   */
  enhance(text: string, results: RecognizerResult[]): RecognizerResult[] {
    if (!text || results.length === 0) return results;
    const lower = text.toLowerCase();

    for (const r of results) {
      if (!r.contextWords || r.contextWords.length === 0) continue;
      const winStart = Math.max(0, r.start - this.contextWindow);
      const winEnd = Math.min(text.length, r.end + this.contextWindow);
      const window = lower.slice(winStart, winEnd);

      const matched = r.contextWords.find((w) => w && window.includes(w.toLowerCase()));
      if (matched !== undefined) {
        const boosted = Math.min(this.maxScore, r.score + this.boostFactor);
        r.score = boosted;
        r.contextWords = [...r.contextWords, `+boost:${matched}`];
      }
    }
    return results;
  }
}

// ----------------------------------------------------------------------------
// Conflict resolution (Presidio's analyzer default behavior)
// ----------------------------------------------------------------------------

/**
 * Comparator that Presidio's AnalyzerEngine uses to order/scores results:
 *  1. Higher score wins.
 *  2. Earlier start wins (tiebreaker).
 *  3. Longer span wins (tiebreaker).
 */
export function compareRecognizerResults(a: RecognizerResult, b: RecognizerResult): number {
  if (a.score !== b.score) return a.score > b.score ? 1 : -1;
  if (a.start !== b.start) return a.start < b.start ? 1 : -1;
  if (a.end !== b.end) return a.end > b.end ? 1 : -1;
  return 0;
}

/**
 * Reconcile — collapse overlapping recognizer results down to one per span.
 * For overlapping ranges, the higher-scoring result wins; non-overlapping
 * results are kept as-is. Mirrors Presidio's `AdditiveScoreEngine` conflict
 * resolution but doesn't alter scores (additive boosting happens elsewhere).
 */
export function reconcileConflicts(results: RecognizerResult[]): RecognizerResult[] {
  if (results.length <= 1) return [...results];

  const sorted = [...results].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - a.end; // wider first within a bucket
  });

  const kept: RecognizerResult[] = [];
  for (const r of sorted) {
    const last = kept[kept.length - 1];
    if (last && r.start < last.end) {
      // Overlaps: keep the higher-scoring of the two.
      if (compareRecognizerResults(r, last) > 0) {
        kept[kept.length - 1] = r;
      }
    } else {
      kept.push(r);
    }
  }
  return kept;
}

// ----------------------------------------------------------------------------
// SyntheticAnalyzerEngine — Presidio AnalyzerEngine local analogue
// ----------------------------------------------------------------------------

export interface AnalyzerOptions {
  language?: string;
  /** Optional entity allow-list. Empty/missing → analyze all known entities. */
  entities?: string[];
  /** If true, run {@link ContextAwareEnhancer} before returning results. */
  enhanceContext?: boolean;
}

export class SyntheticAnalyzerEngine {
  readonly registry: RecognizerRegistry;
  readonly enhancer: ContextAwareEnhancer;

  constructor(registry: RecognizerRegistry, enhancer?: ContextAwareEnhancer) {
    this.registry = registry;
    this.enhancer = enhancer ?? new ContextAwareEnhancer();
  }

  /**
   * Run every registered recognizer over `text`, reconcile overlapping
   * candidates, then apply context-aware scoring.
   */
  analyze(text: string, options: AnalyzerOptions = {}): RecognizerResult[] {
    const { language = "en", entities, enhanceContext = true } = options;
    const safeText = text ?? "";
    if (safeText.trim().length === 0) return [];

    const requestedEntities = entities && entities.length > 0 ? new Set(entities) : null;
    const candidates: RecognizerResult[] = [];

    for (const r of this.registry.getRecognizers()) {
      if (!r.isEnabled()) continue;
      if (r.supportedLanguage !== language) continue;
      if (requestedEntities && !r.supportedEntities.some((e) => requestedEntities.has(e))) {
        continue;
      }
      candidates.push(...r.analyze(safeText));
    }

    const reconciled = reconcileConflicts(candidates);

    if (enhanceContext) {
      this.enhancer.enhance(safeText, reconciled);
    }

    // Presidio-style final ordering: by score desc, then start asc.
    reconciled.sort((a, b) => {
      if (a.score !== b.score) return b.score - a.score;
      return a.start - b.start;
    });
    return reconciled;
  }

  /** Batch analyze convenience: parallel-safe synchronous variant. */
  analyzeBatch(texts: readonly string[], options: AnalyzerOptions = {}): RecognizerResult[][] {
    return texts.map((t) => this.analyze(t, options));
  }
}

// ===========================================================================
// 4. CONCRETE RECOGNIZERS — synthetic-substitution-aware
// ===========================================================================

// ---------- Validators (mirrors Presidio's `validate_result` overrides) -----

function luhnValid(value: string): boolean {
  const digits = value.replace(/\D/g, "");
  if (digits.length < 12 || digits.length > 19) return false;
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (n < 0 || n > 9) return false;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function isProperUsSsn(value: string): boolean {
  const dashIdx = value.indexOf("-");
  if (dashIdx < 0) {
    const digits = value.replace(/\D/g, "");
    if (digits.length !== 9) return false;
    return properSsnDigits(digits);
  }
  const m = /^(\d{3})-(\d{2})-(\d{4})$/.exec(value);
  if (!m) return false;
  return properSsnDigits(m[1]! + m[2]! + m[3]!);
}

function properSsnDigits(digits: string): boolean {
  const area = parseInt(digits.slice(0, 3), 10);
  const group = parseInt(digits.slice(3, 5), 10);
  const serial = parseInt(digits.slice(5, 9), 10);
  if (area === 0 || area === 666 || area >= 900) return false;
  if (group === 0) return false;
  if (serial === 0) return false;
  return true;
}

// ---------- Pattern recognizers (Presidio-style) ---------------------------

class UsSsnRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "US_SSN",
      name: "UsSsnRecognizer",
      patterns: [
        {
          name: "ssn_dashed",
          regex: /\b\d{3}-\d{2}-\d{4}\b/g,
          score: 0.85,
          // bare-SSN is rare; recognize dashed format on its own.
        },
        {
          name: "ssn_undashed_with_context",
          regex: /\b\d{9}\b/g,
          score: 0.3, // baseline very low; ContextAwareEnhancer will boost it
          context: ["ssn", "social security"],
        },
      ],
    });
  }

  override validateResult(result: RecognizerResult): boolean {
    return isProperUsSsn(result.text);
  }
}

class CreditCardRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "CREDIT_CARD",
      name: "CreditCardRecognizer",
      patterns: [
        {
          name: "cc_separated",
          regex: /\b(?:\d[ -]?){12,18}\d\b/g,
          score: 0.5,
          context: ["card", "credit", "visa", "mastercard", "amex", "discover", "cc"],
        },
      ],
    });
  }

  override validateResult(result: RecognizerResult): boolean {
    return luhnValid(result.text);
  }
}

class EmailRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "EMAIL_ADDRESS",
      name: "EmailRecognizer",
      patterns: [
        {
          name: "email",
          regex: /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g,
          score: 0.95,
        },
      ],
    });
  }
}

class PhoneRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "PHONE_NUMBER",
      name: "PhoneRecognizer",
      patterns: [
        {
          name: "phone_us",
          regex: /(?:(?<![+\d])\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/g,
          score: 0.6,
          context: ["phone", "call", "tel", "telephone", "mobile", "cell", "fax"],
        },
        {
          name: "phone_short",
          regex: /\b\d{3}[-.\s]\d{4}\b/g,
          score: 0.4,
          context: ["phone", "call", "tel", "telephone"],
        },
      ],
    });
  }

  override validateResult(result: RecognizerResult): boolean {
    const digits = result.text.replace(/\D/g, "");
    // US phone numbers: 10–11 digits with optional +1 country code.
    return digits.length >= 10 && digits.length <= 11;
  }
}

class ApiKeyRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "API_KEY",
      name: "ApiKeyRecognizer",
      patterns: [
        // AWS access key.
        { name: "aws_access_key", regex: /\bAKIA[0-9A-Z]{16}\b/g, score: 0.97 },
        // GitHub personal access token.
        { name: "github_pat", regex: /\bghp_[a-zA-Z0-9]{36}\b/g, score: 0.97 },
        // OpenAI / Anthropic style keys.
        { name: "openai_key", regex: /\bsk-[a-zA-Z0-9-_]{32,}\b/g, score: 0.95 },
        // Generic api_key=value style.
        {
          name: "generic_key",
          regex: /\b(?:api[_-]?key|access[_-]?token|secret)[:=]\s*[a-zA-Z0-9_-]{16,}\b/gi,
          score: 0.7,
          context: ["api", "key", "token", "secret", "credential"],
        },
      ],
    });
  }
}

class IbanRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "IBAN",
      name: "IbanRecognizer",
      patterns: [
        {
          name: "iban",
          regex: /\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g,
          score: 0.65,
          context: ["iban", "wire", "transfer", "swift", "account"],
        },
      ],
    });
  }
  override validateResult(result: RecognizerResult): boolean {
    return isValidIban(result.text);
  }
}

function mod97(s: string): number {
  let total = 0;
  for (const ch of s) {
    let n: number;
    if (ch >= "0" && ch <= "9") n = ch.charCodeAt(0) - 48;
    else if (ch >= "A" && ch <= "Z") n = ch.charCodeAt(0) - 55;
    else return -1;
    if (n < 0 || n > 35) return -1;
    // Multiply current total by 10 and add digit (≈rolling mod 97 with base 10).
    total = ((total * 10) + n) % 97;
  }
  return total;
}

function isValidIban(s: string): boolean {
  const compact = s.replace(/\s+/g, "");
  if (compact.length < 15 || compact.length > 34) return false;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(compact)) return false;
  // Rearrange: move first 4 chars to end.
  const rearranged = compact.slice(4) + compact.slice(0, 4);
  return mod97(rearranged) === 1;
}

// -------- Compound recognizers (synthetic-specific) ----------------------

class PersonRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "PERSON",
      name: "PersonRecognizer",
      patterns: [
        {
          name: "titled_name",
          regex: /(?:patient|client|user|employee|customer|subject|source|mr\.?|mrs\.?|ms\.?|dr\.?|prof\.?)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)+)\b/g,
          score: 0.85,
        },
        {
          name: "named_label",
          regex: /(?:name[d]?[:\s]+)([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)+)/gi,
          score: 0.8,
        },
        {
          name: "between_prep",
          regex: /(?:between|by|from|to)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)+)\b/g,
          score: 0.6,
        },
      ],
      context: ["patient", "client", "user", "employee", "name"],
    });
  }
}

class OrganizationRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "ORGANIZATION",
      name: "OrganizationRecognizer",
      patterns: [
        {
          name: "org_suffix",
          regex: /\b[A-Z][A-Za-z]*(?:\s+[A-Z][A-Za-z]+)*\s+(?:Corp\.?|Inc\.?|LLC|Ltd\.?|Company|Ventures|Partners|Group|Systems|Labs?|Industries|Technologies)\b/g,
          score: 0.85,
        },
      ],
    });
  }
}

class DollarAmountRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "DOLLAR_AMOUNT",
      name: "DollarAmountRecognizer",
      patterns: [
        // $1,234.56 (USD), $12M, $4.2K, $1.5 Billion, etc.
        {
          name: "money",
          regex: /\$\d{1,3}(?:,\d{3})*(?:\.\d+)?\s?(?:M|K|B|m|k|b|bn|million|billion|thousand)?\b/gi,
          score: 0.85,
          context: ["revenue", "salary", "income", "cost", "price", "fee", "amount"],
        },
      ],
    });
  }
}

class PatientIdRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "PATIENT_ID",
      name: "PatientIdRecognizer",
      patterns: [
        {
          name: "patient_id",
          regex: /\b(?:patient\s*id|mrn|record\s*(?:#|no\.?|number)|id)[:\s#]*([A-Z0-9-]{4,12})\b/gi,
          score: 0.8,
          context: ["patient", "mrn", "record", "id"],
        },
      ],
    });
  }
}

class DateRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "DATE_TIME",
      name: "DateRecognizer",
      patterns: [
        {
          name: "date_iso",
          regex: /\b(?:19|20)\d{2}-\d{2}-\d{2}\b/g,
          score: 0.9,
        },
        {
          name: "date_us",
          regex: /\b\d{1,2}\/\d{1,2}\/(?:19|20)\d{2}\b/g,
          score: 0.85,
        },
      ],
      context: ["dob", "birth", "born", "date", "issued"],
    });
  }
}

class LocationRecognizer extends PatternRecognizer {
  constructor() {
    super({
      supportedEntity: "LOCATION",
      name: "LocationRecognizer",
      patterns: [
        {
          name: "address_zip",
          regex: /\b\d{1,5}\s+[A-Z][a-zA-Z]+\s+(?:Street|St|Avenue|Ave|Boulevard|Blvd|Road|Rd|Lane|Ln|Drive|Dr|Court|Ct)\b/g,
          score: 0.7,
          context: ["address", "located", "lives", "residence"],
        },
      ],
    });
  }
}

// ===========================================================================
// 5. SYNTHETIC REGISTRY (default recognized entity configuration)
// ===========================================================================

/** Default synthetic recognizer registry — all built-in recognizers. */
export const SYNTHETIC_REGISTRY: RecognizerRegistry = new RecognizerRegistry();

(function loadSyntheticDefaults() {
  for (const r of [
    new UsSsnRecognizer(),
    new CreditCardRecognizer(),
    new EmailRecognizer(),
    new PhoneRecognizer(),
    new ApiKeyRecognizer(),
    new IbanRecognizer(),
    new PersonRecognizer(),
    new OrganizationRecognizer(),
    new DollarAmountRecognizer(),
    new PatientIdRecognizer(),
    new DateRecognizer(),
    new LocationRecognizer(),
  ]) {
    SYNTHETIC_REGISTRY.register(r);
  }
})();

/**
 * Default analyzer engine bound to {@link SYNTHETIC_REGISTRY}. Suitable for
 * most synthetic-substitution use cases. Callers may construct private
 * engines with custom registries for specialized pipelines.
 */
export const SYNTHETIC_ANALYZER: SyntheticAnalyzerEngine = new SyntheticAnalyzerEngine(SYNTHETIC_REGISTRY);

// ===========================================================================
// 6. ANONYMIZER ENGINE & OPERATORS
// ===========================================================================

export interface OperatorParams {
  /** The original text of the matched span (always provided). */
  text: string;
  /** Result the operator is anonymizing (entityType, start, end, …). */
  result: RecognizerResult;
  /** Index of this match within the text (for deterministic replacements). */
  index: number;
  /** Index within its entity type (for numbered operators). */
  entityIndex: number;
  /** Last synthetic state for randomised operators (default 0). */
  rngSeed?: number;
}

export interface OperatorConfig {
  /** Stable name (e.g. "replace", "mask"). */
  type: string;
  /** Optional parameters passed to the operator (mask char, hash salt, …). */
  params?: Record<string, string | number | boolean>;
}

/**
 * Operator — base class for anonymization operators.
 * Mirrors Presidio's `Operator` Python class.
 */
export abstract class Operator {
  abstract readonly name: string;
  abstract operate(params: OperatorParams): string;
  /** Pre-flight validation hook. Default accepts everything. */
  validate(_params: OperatorParams): boolean { return true; }
}

/**
 * ReplaceOperator — replaces the matched text with a synthetic version
 * (e.g. synthetic names, masked IDs, etc.).
 */
export class ReplaceOperator extends Operator {
  override readonly name = "replace";
  constructor(private readonly generator: (params: OperatorParams) => string) {
    super();
  }
  override operate(params: OperatorParams): string {
    return this.generator(params);
  }
}

/**
 * MaskOperator — replaces characters with a mask, optionally preserving
 * the *n* trailing characters (Presidio-native behavior).
 */
export class MaskOperator extends Operator {
  override readonly name = "mask";
  constructor(
    private readonly opts: {
      maskChar?: string;
      charsToMask?: number;
      fromEnd?: boolean;
      preserveFormat?: boolean;
    } = {},
  ) {
    super();
  }
  override operate(params: OperatorParams): string {
    return maskText(params.text, this.opts);
  }
}

/**
 * RedactOperator — replaces the matched text with a fixed placeholder
 * (e.g. "[REDACTED]"). Drops length fidelity entirely.
 */
export class RedactOperator extends Operator {
  override readonly name = "redact";
  constructor(private readonly placeholder: string = "[REDACTED]") {
    super();
  }
  override operate(_params: OperatorParams): string {
    return this.placeholder;
  }
}

/**
 * HashOperator — deterministic cryptographic-style hash of the original.
 * Two occurrences of the same text produce the same hash by default.
 */
export class HashOperator extends Operator {
  override readonly name = "hash";
  constructor(private readonly opts: { salt?: string; length?: number } = {}) {
    super();
  }
  override operate(params: OperatorParams): string {
    return hashForReplacement(params.text, this.opts.salt ?? "", this.opts.length ?? 12);
  }
}

// ----------------------------------------------------------------------------
// Synthetic value pools (kept intentionally simple; demo-quality as noted)
// ----------------------------------------------------------------------------

const SYNTHETIC_NAMES = [
  "Alex Rivera", "Jordan Chen", "Morgan Park", "Casey Williams", "Taylor Brooks",
  "Riley Nguyen", "Quinn Patel", "Avery Kim", "Blake Torres", "Dakota Singh",
  "Reese Okafor", "Skyler Yamamoto", "Hayden Müller", "Emerson Silva", "Finley Okonkwo",
];

const SYNTHETIC_ORGS = [
  "NexGen Systems", "Pinnacle Dynamics", "QuantumBridge Labs", "Solara Industries",
  "Vertex Innovations", "Catalyst Group", "Aurora Technologies", "Horizon Partners",
];

const SYNTHETIC_LOCATIONS = [
  "Maplewood District", "Riverside Heights", "Cedar Grove", "Willow Creek",
  "Oakhaven", "Pinehurst", "Brookside", "Sunnyside Terrace",
];

/**
 * Reserved counter state for sequential/reproducible synthetic output.
 * Each call to {@link applySyntheticSubstitution} should reset this so
 * re-runs over the same input yield the same mappings.
 */
const syntheticCounters: Record<string, number> = {
  name: 0,
  organization: 0,
  location: 0,
  email: 0,
  phone: 0,
  ssn: 0,
  card: 0,
  api_key: 0,
  iban: 0,
  patient_id: 0,
  amount: 0,
  date: 0,
  address: 0,
};

function resetSyntheticCounters(): void {
  for (const key of Object.keys(syntheticCounters)) {
    syntheticCounters[key] = 0;
  }
}

function nextNameReplacement(): string {
  const idx = syntheticCounters.name;
  syntheticCounters.name += 1;
  return SYNTHETIC_NAMES[idx % SYNTHETIC_NAMES.length]!;
}

function nextOrgReplacement(): string {
  const idx = syntheticCounters.organization;
  syntheticCounters.organization += 1;
  return SYNTHETIC_ORGS[idx % SYNTHETIC_ORGS.length]!;
}

function nextLocationReplacement(): string {
  const idx = syntheticCounters.location;
  syntheticCounters.location += 1;
  return SYNTHETIC_LOCATIONS[idx % SYNTHETIC_LOCATIONS.length]!;
}

function generateSyntheticId(type: LegacyEntityKind): string {
  const rand = (max: number, min = 0) => Math.floor(Math.random() * (max - min + 1)) + min;
  switch (type) {
    case "ssn":      return `XXX-${rand(9999, 1000)}-XXXX`;
    case "phone":    return `(555) ${rand(9999, 1000)}-XXXX`;
    case "email":    return `user${rand(9999)}@example.com`;
    case "id":       return `MRN-${rand(999999, 100000)}`;
    case "card":     return `XXXX-XXXX-XXXX-${rand(9999, 1000)}`;
    case "credential": return "[REDACTED-CREDENTIAL]";
    case "iban":     return `XX${rand(99, 10)}XXXX${rand(99999999, 10000000)}`;
    case "date":     return "YYYY-MM-DD";
    case "address":  return SYNTHETIC_LOCATIONS[(syntheticCounters.location++) % SYNTHETIC_LOCATIONS.length]!;
    case "location": return nextLocationReplacement();
    default:         return "[REDACTED]";
  }
}

function magnitudeAwareAmountReplacement(original: string): string {
  const originalLower = original.toLowerCase();
  if (originalLower.includes("billion") || originalLower.endsWith("b") || /\d+b/i.test(original)) return "$XX.XB";
  if (originalLower.includes("million") || originalLower.endsWith("m") || /\d+m/i.test(original))  return "$XX.XM";
  if (originalLower.includes("thousand") || originalLower.endsWith("k") || /\d+k/i.test(original)) return "$XX.XK";
  const num = parseFloat(originalLower.replace(/[$,_]/g, ""));
  if (Number.isFinite(num)) {
    if (num >= 1_000_000) return "$XX.XM";
    if (num >= 1_000)     return "$X,XXX";
  }
  return "$XXX.XX";
}

function hashForReplacement(text: string, salt: string, length: number): string {
  // Deterministic 32-bit FNV-1a + salt; produces hex of `length` chars.
  let h = 0x811c9dc5;
  const input = `${salt}|${text}`;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  const hex = (h >>> 0).toString(16).padStart(8, "0");
  return hex.length >= length ? hex.slice(0, length) : hex.repeat(Math.ceil(length / hex.length)).slice(0, length);
}

function maskText(text: string, opts: { maskChar?: string; charsToMask?: number; fromEnd?: boolean; preserveFormat?: boolean }): string {
  const maskChar = opts.maskChar ?? "*";
  const charsToMask = opts.charsToMask ?? text.length;
  const fromEnd = opts.fromEnd ?? false;
  const preserveFormat = opts.preserveFormat ?? true;

  if (!preserveFormat) {
    return maskChar.repeat(Math.min(charsToMask, text.length));
  }

  const chars = [...text];
  const indices = fromEnd
    ? Array.from({ length: Math.min(charsToMask, chars.length) }, (_, k) => chars.length - 1 - k)
    : Array.from({ length: Math.min(charsToMask, chars.length) }, (_, k) => k);

  const indexSet = new Set(indices);
  return chars.map((c, i) => (indexSet.has(i) || /\d|[A-Za-z]/.test(c) ? (indexSet.has(i) ? maskChar : c) : c)).join("");
}

// ----------------------------------------------------------------------------
// Operator configuration (defaults)
// ----------------------------------------------------------------------------

export interface AnonymizerOperatorConfig {
  US_SSN: OperatorConfig;
  CREDIT_CARD: OperatorConfig;
  EMAIL_ADDRESS: OperatorConfig;
  PHONE_NUMBER: OperatorConfig;
  API_KEY: OperatorConfig;
  IBAN: OperatorConfig;
  PERSON: OperatorConfig;
  ORGANIZATION: OperatorConfig;
  DOLLAR_AMOUNT: OperatorConfig;
  PATIENT_ID: OperatorConfig;
  DATE_TIME: OperatorConfig;
  LOCATION: OperatorConfig;
}

/**
 * Default operator configuration. Mirrors Presidio's default
 * `OperatorConfig` map (replace for free-form PII, mask for structured IDs).
 */
export const DEFAULT_OPERATOR_CONFIG: AnonymizerOperatorConfig = {
  US_SSN:        { type: "replace" }, // produces XXX-XXXX-XXXX
  CREDIT_CARD:   { type: "mask",     params: { maskChar: "*", charsToMask: 12, fromEnd: true } },
  EMAIL_ADDRESS: { type: "replace" }, // produces userNNN@example.com
  PHONE_NUMBER:  { type: "replace" }, // produces (555) XXXX-XXXX
  API_KEY:       { type: "redact",   params: { placeholder: "[REDACTED-CREDENTIAL]" } },
  IBAN:          { type: "replace" }, // produces masked IBAN
  PERSON:        { type: "replace" }, // rotates synthetic names
  ORGANIZATION:  { type: "replace" }, // rotates synthetic orgs
  DOLLAR_AMOUNT: { type: "replace" }, // magnitude-aware masking
  PATIENT_ID:    { type: "replace" }, // produces MRN-NNNNNN
  DATE_TIME:     { type: "replace", params: { placeholder: "YYYY-MM-DD" } },
  LOCATION:      { type: "replace" }, // rotates synthetic locations
};

// ----------------------------------------------------------------------------
// Per-persona operator overrides (preserves legacy persona hardRules)
// ----------------------------------------------------------------------------

const PERSONA_OPERATOR_OVERRIDES: Partial<Record<PersonaId, Partial<AnonymizerOperatorConfig>>> = {
  doctor: {
    US_SSN: { type: "replace" },
    PATIENT_ID: { type: "replace" },
    PERSON: { type: "replace" },
    API_KEY: { type: "redact", params: { placeholder: "[REDACTED-CREDENTIAL]" } },
  },
  developer: {
    API_KEY: { type: "redact", params: { placeholder: "[REDACTED-CREDENTIAL]" } },
    EMAIL_ADDRESS: { type: "hash", params: { length: 16 } },
    IP_ADDRESS: { type: "replace" },
  } as Partial<AnonymizerOperatorConfig>,
  journalist: {
    PERSON: { type: "replace" },
    LOCATION: { type: "replace" },
    PHONE_NUMBER: { type: "replace" },
  },
  enterprise: {
    PERSON: { type: "replace" },
    DOLLAR_AMOUNT: { type: "replace" },
    API_KEY: { type: "redact", params: { placeholder: "[REDACTED-CREDENTIAL]" } },
  },
  researcher: {
    PERSON: { type: "replace" },
    PATIENT_ID: { type: "replace" },
  },
};

// ----------------------------------------------------------------------------
// SyntheticAnonymizerEngine
// ----------------------------------------------------------------------------

/**
 * SyntheticAnonymizerEngine — applies registered operators to a span list,
 * producing anonymized text and per-span mappings.
 *
 * Mirrors Presidio's `AnonymizerEngine.anonymize()` semantics with the
 * added ability to surface structured {@link EntityMapping} records so
 * callers can show "what was redacted" diagnostics.
 */
export class SyntheticAnonymizerEngine {
  readonly operators: Map<string, Operator> = new Map();

  constructor(private readonly operatorConfig: AnonymizerOperatorConfig = DEFAULT_OPERATOR_CONFIG) {
    this.installDefaultOperators();
  }

  private installDefaultOperators(): void {
    this.operators.set("replace", new ReplaceOperator((params) => {
      const kind = PRESIDIO_TO_LEGACY[params.result.entityType] ?? "id";
      // For persons and orgs: round-robin pool replacement.
      if (params.result.entityType === "PERSON")       return nextNameReplacement();
      if (params.result.entityType === "ORGANIZATION") return nextOrgReplacement();
      if (params.result.entityType === "LOCATION")     return nextLocationReplacement();
      if (params.result.entityType === "DOLLAR_AMOUNT") return magnitudeAwareAmountReplacement(params.text);
      if (params.result.entityType === "PATIENT_ID")   return `ID: ${generateSyntheticId("id")}`;
      if (params.result.entityType === "API_KEY")      return generateSyntheticId("credential");
      for (const [type, cfg] of Object.entries(this.operatorConfig)) {
        if (type === params.result.entityType && cfg.type === "replace") {
          // Use the legacy generator keyed off the mapped legacy kind.
          return generateSyntheticId(kind);
        }
      }
      return generateSyntheticId(kind);
    }));
    this.operators.set("mask", new MaskOperator());
    this.operators.set("redact", new RedactOperator("[REDACTED]"));
    this.operators.set("hash", new HashOperator());
  }

  /**
   * Apply operator configuration to the matched spans in `results` and
   * produce the anonymized text + per-span mapping records.
   */
  anonymize(
    text: string,
    results: RecognizerResult[],
    overrides: Partial<AnonymizerOperatorConfig> = {},
  ): { anonymizedText: string; items: { original: string; anonymized: string; result: RecognizerResult; operator: string }[] } {
    const safeText = text ?? "";
    const config: AnonymizerOperatorConfig = { ...this.operatorConfig, ...overrides };
    const items: { original: string; anonymized: string; result: RecognizerResult; operator: string }[] = [];

    // Process largest spans first to avoid partial overlaps in output. This
    // mirrors Presidio's default reverse-order application of operators.
    const ordered = [...results].sort((a, b) => (b.end - b.start) - (a.end - a.start));
    let output = safeText;
    const perTypeIndex = new Map<string, number>();

    for (const result of ordered) {
      const cfg = (config as Record<string, OperatorConfig | undefined>)[result.entityType];
      const operatorName = cfg?.type ?? "replace";
      const operator = this.operators.get(operatorName) ?? this.operators.get("replace")!;

      const entityIndex = (perTypeIndex.get(result.entityType) ?? 0);
      perTypeIndex.set(result.entityType, entityIndex + 1);

      const anonymized = operator.operate({
        text: result.text,
        result,
        index: items.length,
        entityIndex,
      });

      items.push({
        original: result.text,
        anonymized,
        result,
        operator: operatorName,
      });

      // Escape regex special characters in original so replacement is literal.
      const safe = result.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      output = output.replace(new RegExp(safe, "g"), anonymized);
    }

    return { anonymizedText: output, items };
  }
}

// ----------------------------------------------------------------------------
// Mapping from Presidio entity types → legacy lower-case kinds
// ----------------------------------------------------------------------------

const PRESIDIO_TO_LEGACY: Record<string, LegacyEntityKind> = {
  US_SSN: "ssn",
  CREDIT_CARD: "card",
  EMAIL_ADDRESS: "email",
  PHONE_NUMBER: "phone",
  API_KEY: "credential",
  IBAN: "id",
  PERSON: "name",
  ORGANIZATION: "organization",
  DOLLAR_AMOUNT: "amount",
  PATIENT_ID: "id",
  DATE_TIME: "date",
  LOCATION: "location",
};

// ----------------------------------------------------------------------------
// Detection of credit cards / IBAN / etc. used by the inline persona helper
// ----------------------------------------------------------------------------

function runInlineSyntheticDetection(text: string): RecognizerResult[] {
  const lower = text.toLowerCase();
  const findings: RecognizerResult[] = [];
  if (/\b\d{3}-\d{2}-\d{4}\b/.test(lower)) {
    findings.push({ entityType: "US_SSN", text: "ssn-prefix", start: 0, end: 0, score: 1 });
  }
  if (/\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i.test(lower)) {
    findings.push({ entityType: "EMAIL_ADDRESS", text: "email-prefix", start: 0, end: 0, score: 1 });
  }
  if (/\bAKIA[0-9A-Z]{16}\b/.test(upper(text))) {
    findings.push({ entityType: "API_KEY", text: "api-key-prefix", start: 0, end: 0, score: 1 });
  }
  return findings;
}

function upper(s: string): string { return s.toUpperCase(); }

// ===========================================================================
// 7. SYNTHETIC SUBSTITUTION (REFACTORED — full Presidio pipeline)
// ===========================================================================

/**
 * Helper factory: build a configured analyzers + anonymizer pair from a
 * persona. Mirrors how Presidio's Python `AnalyzerEngine` + `AnonymizerEngine`
 * are usually paired in production workflows.
 */
export function buildSyntheticPipeline(persona?: PersonaId): {
  registry: RecognizerRegistry;
  analyzer: SyntheticAnalyzerEngine;
  anonymizer: SyntheticAnonymizerEngine;
} {
  const registry = SYNTHETIC_REGISTRY;
  const analyzer = new SyntheticAnalyzerEngine(registry);
  const overrides = persona ? (PERSONA_OPERATOR_OVERRIDES[persona] ?? {}) : {};
  const anonymizer = new SyntheticAnonymizerEngine({
    ...DEFAULT_OPERATOR_CONFIG,
    ...overrides,
  });
  return { registry, analyzer, anonymizer };
}

/**
 * Apply synthetic substitution to a piece of text, replacing PII with
 * semantically-equivalent fake values.
 *
 * The implementation now drives detection through {@link SyntheticAnalyzerEngine}
 * (mirroring Presidio's AnalyzerEngine) and transformation through
 * {@link SyntheticAnonymizerEngine} (mirroring Presidio's AnonymizerEngine).
 * Resulting {@link EntityMapping} records include Presidio-style fields
 * (`entityType`, `score`, `start`, `end`, `recognizerName`, `operatorName`)
 * alongside the legacy lowercase `type`.
 *
 * @param text - Input text containing potential PII
 * @param opts - Optional overrides for the pipeline
 */
export function applySyntheticSubstitution(text: string, opts?: { persona?: PersonaId }): SyntheticResult {
  const safeText = text ?? "";
  resetSyntheticCounters();

  const pipeline = buildSyntheticPipeline(opts?.persona);
  const results = pipeline.analyzer.analyze(safeText, { enhanceContext: true });

  const { anonymizedText, items } = pipeline.anonymizer.anonymize(safeText, results);

  const mappings: EntityMapping[] = items.map((item) => ({
    original: item.original,
    synthetic: item.anonymized,
    type: PRESIDIO_TO_LEGACY[item.result.entityType] ?? "id",
    entityType: item.result.entityType,
    score: item.result.score,
    start: item.result.start,
    end: item.result.end,
    recognizerName: item.result.recognizerName,
    operatorName: item.operator,
  }));

  const statsPreserved: string[] = [];
  if (mappings.some((m) => m.type === "name" || m.type === "organization")) statsPreserved.push("Entity relationships preserved");
  if (mappings.some((m) => m.type === "amount"))                              statsPreserved.push("Value ranges preserved");
  if (mappings.some((m) => m.type === "ssn" || m.type === "id"))              statsPreserved.push("Record structure preserved");
  if (mappings.some((m) => m.type === "location" || m.type === "address"))     statsPreserved.push("Geographic context replaced");
  if (mappings.length === 0)                                                  statsPreserved.push("No sensitive entities detected");
  if (mappings.length > 0 && statsPreserved.length < 2)                       statsPreserved.push("Semantic patterns maintained");

  const operatorsApplied = Array.from(new Set(mappings.map((m) => m.operatorName).filter(Boolean))) as string[];

  return {
    transformedText: anonymizedText,
    mappings,
    entityCount: mappings.length,
    statsPreserved,
    findings: results,
    operatorsApplied,
  };
}

// ===========================================================================
// 8. WATERMARKING (zero-width Unicode)
// ===========================================================================

const WATERMARK_CHARS = {
  "0": "\u200B", // ZERO WIDTH SPACE
  "1": "\u200C", // ZERO WIDTH NON-JOINER
} as const;

const WATERMARK_REVERSE: Record<string, string> = {
  "\u200B": "0",
  "\u200C": "1",
};

function hashString(str: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  const combined = (4294967296 * (2097151 & h2) + (h1 >>> 0));
  return (combined >>> 0).toString(2).padStart(32, "0");
}

function encodeBitsToWatermark(bits: string): string {
  return bits.split("").map((bit) => WATERMARK_CHARS[bit as "0" | "1"]).join("");
}

function decodeWatermarkFromText(text: string): string {
  let bits = "";
  for (const char of text) {
    const r = WATERMARK_REVERSE[char];
    if (r !== undefined) bits += r;
  }
  return bits;
}

/**
 * Embeds an invisible watermark in text using zero-width Unicode characters.
 */
export function embedWatermark(
  text: string,
  privacyLevel: PrivacyLevel,
  query: string,
): WatermarkResult {
  const timestamp = Date.now();
  const queryHash = hashString(query).slice(0, 16);
  const userFingerprint = (typeof navigator !== "undefined" && navigator?.userAgent
    ? hashString(navigator.userAgent)
    : hashString("unknown")
  ).slice(0, 8);

  const metadata: WatermarkMetadata = {
    timestamp,
    privacyLevel,
    queryHash,
    userFingerprint,
  };

  const tsBits = timestamp.toString(2).padStart(48, "0");
  const levelBits = ["LOW", "STANDARD", "MEDIUM", "HIGH", "MAXIMUM"]
    .indexOf(privacyLevel)
    .toString(2)
    .padStart(3, "0");
  const hashBits = queryHash;
  const fpBits = userFingerprint;

  const fullBits = tsBits + levelBits + hashBits + fpBits;
  const watermark = encodeBitsToWatermark(fullBits);

  const sentenceEnd = text.search(/[.!?]\s/);
  const insertPos = sentenceEnd > 0 ? sentenceEnd + 1 : Math.floor(text.length / 2);

  const watermarkedText = text.slice(0, insertPos) + watermark + text.slice(insertPos);

  const humanReadable = `Privacy: ${privacyLevel} | Query: ${queryHash.slice(0, 6)}... | Time: ${new Date(timestamp).toISOString()} | User: ${userFingerprint.slice(0, 4)}...`;

  return {
    watermarkedText,
    metadata,
    encodedLength: watermark.length,
    humanReadable,
  };
}

/**
 * Detects and extracts watermark metadata from text. Returns a result with
 * a confidence within [0, 100].
 */
export function detectWatermark(text: string): WatermarkDetection {
  const bits = decodeWatermarkFromText(text);

  if (bits.length < 48) {
    return { detected: false, confidence: 0 };
  }

  const tsBits = bits.slice(0, 48);
  const timestamp = parseInt(tsBits, 2);
  const now = Date.now();
  const isValidTimestamp = timestamp > 1700000000000 && timestamp <= now + 86400000;

  if (!isValidTimestamp) {
    return { detected: false, confidence: 0 };
  }

  const levelIdx = parseInt(bits.slice(48, 51), 2);
  const allLevels: PrivacyLevel[] = ["LOW", "STANDARD", "MEDIUM", "HIGH", "MAXIMUM"];
  const level: PrivacyLevel = allLevels[levelIdx] ?? "LOW";
  const queryHash = bits.slice(51, 67);
  const userFingerprint = bits.slice(67, 75);

  return {
    detected: true,
    metadata: {
      timestamp,
      privacyLevel: level,
      queryHash,
      userFingerprint,
    },
    confidence: Math.min(100, (bits.length / 75) * 100),
  };
}

// ===========================================================================
// 9. PROCESS ENHANCED — integrated Presidio pipeline
// ===========================================================================

/** Maximum allowed lengths for input (kept in sync with `INPUT_LIMITS`). */
const MAX_REQUEST_LENGTH = 10_000;
const MAX_DATA_LENGTH = 100_000;

/**
 * Enhanced processing pipeline. Mirrors Presidio's
 * `AnalyzerEngine.analyze() → AnonymizerEngine.anonymize()` orchestration
 * with persona selection, hard-rule enforcement, and watermarking on top.
 */
export async function processEnhanced(req: EnhancedProcessRequest): Promise<EnhancedProcessResponse> {
  try {
    // ----- Input validation -----
    if (req.request === null || req.request === undefined || typeof req.request !== "string") {
      throw new Error("Request must be a non-empty string");
    }
    if (req.request.trim().length === 0) {
      throw new Error("Request cannot be empty");
    }
    if (req.request.length > MAX_REQUEST_LENGTH) {
      throw new Error(`Request exceeds maximum length of ${MAX_REQUEST_LENGTH} characters`);
    }
    if (req.data && req.data.length > MAX_DATA_LENGTH) {
      throw new Error(`Data exceeds maximum length of ${MAX_DATA_LENGTH} characters`);
    }

    const { processWithPrivacy } = await import("./privacy-layer");

    // ----- 1. Detect persona (auto-mode uses PII-aware detection) -----
    const personaId = req.personaId || "auto";
    let detectedPersona: PersonaId = personaId;
    let personaConfidence = 100;

    if (personaId === "auto") {
      const detection = detectPersona(req.request, req.data);
      detectedPersona = detection.detectedPersona;
      personaConfidence = detection.confidence;
    }

    // ----- 2. Synthetic substitution (Presidio analyzer + anonymizer) -----
    let syntheticResult: SyntheticResult | undefined;
    let processedData = req.data;

    if (req.useSyntheticSubstitution && req.data) {
      syntheticResult = applySyntheticSubstitution(req.data, { persona: detectedPersona });
      processedData = syntheticResult.transformedText;
    }

    // ----- 3. Base privacy analysis -----
    const baseResponse = await processWithPrivacy({
      request: req.request,
      data: processedData || undefined,
      overrideLevel: req.overrideLevel,
    });

    // ----- 4. Persona rules -----
    const persona = PERSONAS[detectedPersona];
    const personaRules = applyPersonaRules(
      detectedPersona,
      baseResponse.privacy.level,
      baseResponse.analysis.sensitivityScore,
    );

    // ----- 5. Re-process if persona changed the level -----
    let finalPrivacy = baseResponse.privacy;
    let resultText = baseResponse.simulatedResult;

    if (personaRules.finalLevel !== baseResponse.privacy.level) {
      const reprocess = await processWithPrivacy({
        request: req.request,
        data: processedData || undefined,
        overrideLevel: personaRules.finalLevel,
      });
      finalPrivacy = reprocess.privacy;
      resultText = reprocess.simulatedResult;
    }

    // ----- 6. Watermark (Presidio-faithful: applied after anonymization) -----
    let watermarkResult: WatermarkResult | undefined;
    if (req.enableWatermark !== false) {
      watermarkResult = embedWatermark(resultText, finalPrivacy.level, req.request);
      resultText = watermarkResult.watermarkedText;
    }

    return {
      analysis: baseResponse.analysis,
      privacy: finalPrivacy,
      simulatedResult: resultText,
      persona: {
        id: detectedPersona,
        label: persona.label,
        detected: personaId === "auto" && detectedPersona !== "auto",
        confidence: personaConfidence,
        appliedRules: personaRules.appliedRules,
        ruleExplanation: personaRules.explanation,
      },
      syntheticSubstitution: syntheticResult,
      watermark: watermarkResult,
    };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("processEnhanced error:", error);
    throw new Error(`Privacy processing failed: ${error instanceof Error ? error.message : "Unknown error"}`);
  }
}

// ===========================================================================
// 10. HELPERS & BATCH SUPPORT
// ===========================================================================

/**
 * Run the synthetic Presidio-style analyzer over a list of texts.
 *
 * @param texts        - Texts to analyze
 * @param options      - Optional analyzer options
 * @returns Array of `RecognizerResult[]`, one per input text
 */
export function analyzeSyntheticBatch(
  texts: readonly string[],
  options: AnalyzerOptions = {},
): RecognizerResult[][] {
  return SYNTHETIC_ANALYZER.analyzeBatch(texts, options);
}

/**
 * Build an anonymizer configured for a specific persona. Mirrors the
 * `OperatorConfig` per use-case pattern in Presidio.
 */
export function buildAnonymizerForPersona(persona: PersonaId): SyntheticAnonymizerEngine {
  const overrides = PERSONA_OPERATOR_OVERRIDES[persona] ?? {};
  return new SyntheticAnonymizerEngine({ ...DEFAULT_OPERATOR_CONFIG, ...overrides });
}

/**
 * Detect personas with explicit Presidio findings. Use this in flows where
 * PII has already been detected and you want avoid re-analyzing.
 */
export function detectPersonaFromPII(
  request: string,
  data: string | undefined,
  piiFindings: RecognizerResult[],
): PersonaDetectionResult {
  return detectPersona(request, data, piiFindings);
}

// ===========================================================================
// Public re-exports of the framework symbols
// ===========================================================================

export {
  // Re-export the framework so consumers can opt into Presidio-style usage.
  Recognizer,
  PatternRecognizer,
  DenyListRecognizer,
  RecognizerRegistry,
  ContextAwareEnhancer,
  SyntheticAnalyzerEngine,
  SyntheticAnonymizerEngine,
  Operator,
  ReplaceOperator,
  MaskOperator,
  RedactOperator,
  HashOperator,
};
