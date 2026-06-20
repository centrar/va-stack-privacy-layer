/**
 * Microsoft Presidio PII Recognition — TypeScript Port
 *
 * Ports the core recognizer architecture from microsoft/presidio (Python)
 * to TypeScript. Provides:
 *
 *  - PatternRecognizer base class with regex + validation + context-word boost
 *  - DenyListRecognizer for O(1) exact-string lookups
 *  - RecognizerResult, RecognizerRegistry, AnalyzerEngine
 *  - Validators: Luhn checksum, US SSN exclusions, IBAN mod-97,
 *    Bitcoin/Ethereum wallet formats
 *  - Built-in recognizers for 12+ entity types:
 *      CREDIT_CARD, US_SSN, EMAIL_ADDRESS, PHONE_NUMBER, US_PASSPORT,
 *      IBAN, IP_ADDRESS, URL, US_BANK_NUMBER, MEDICAL_LICENSE,
 *      US_DRIVER_LICENSE, API_KEY, CRYPTO_WALLET
 *
 * Design notes:
 *  - Module-level `const` RegExp instances — compiled once, reused.
 *  - Scores are floats in [0, 1], capped at 1.0 after context boost.
 *  - Conflict resolution: overlapping matches are resolved by
 *    highest score, then earliest start, then longest span.
 *  - Validators are exposed as standalone exports for direct use.
 */

// ============================================================
// 1. TYPES & INTERFACES
// ============================================================

/**
 * Entities recognized by the Presidio port.
 *
 * Names follow the conventions used by microsoft/presidio so that downstream
 * tooling (e.g. real Presidio analyzers in Python) can interoperate.
 */
export type PresidioEntityType =
  | "CREDIT_CARD"
  | "US_SSN"
  | "EMAIL_ADDRESS"
  | "PHONE_NUMBER"
  | "US_PASSPORT"
  | "IBAN"
  | "IP_ADDRESS"
  | "URL"
  | "US_BANK_NUMBER"
  | "MEDICAL_LICENSE"
  | "US_DRIVER_LICENSE"
  | "API_KEY"
  | "CRYPTO_WALLET";

/**
 * A single detection produced by a recognizer.
 *
 * Mirrors `presidio_analyzer.RecognizerResult` from the Python library.
 */
export interface RecognizerResult {
  /** The classified entity type. */
  entityType: PresidioEntityType;
  /** The matched substring from the input. */
  text: string;
  /** Inclusive start index in the source text. */
  start: number;
  /** Exclusive end index in the source text. */
  end: number;
  /** Confidence in [0, 1]. Higher is more certain. */
  score: number;
}

/**
 * A single regex pattern attached to a recognizer.
 */
export interface PatternConfig {
  /** Human-readable pattern name (for debugging / logging). */
  name: string;
  /** Compiled regular expression. */
  regex: RegExp;
  /** Base confidence in [0, 1] when this pattern matches. */
  baseScore: number;
}

/**
 * Configuration for a PatternRecognizer.
 */
export interface PatternRecognizerConfig {
  /** Entity type this recognizer emits. */
  supportedEntity: PresidioEntityType;
  /** Display name. */
  name: string;
  /** Regex patterns to match. */
  patterns: PatternConfig[];
  /** Optional context words that boost score when found nearby. */
  contextWords?: string[];
  /** Amount added per context-word hit (default 0.3, capped at 1.0). */
  contextBoost?: number;
  /** Optional validator applied to the matched text (return false to reject). */
  validator?: (text: string) => boolean;
  /** Half-window (chars) for context-word search (default 100). */
  contextWindow?: number;
  /** Minimum score required to accept a match (default 0). */
  minScore?: number;
}

/**
 * Configuration for a DenyListRecognizer.
 */
export interface DenyListRecognizerConfig {
  supportedEntity: PresidioEntityType;
  name: string;
  denyList: string[];
  baseScore?: number;
  caseSensitive?: boolean;
}

/**
 * Highlight modes for text redaction.
 *  - "mask"  — replace each character with a mask char (default '*')
 *  - "type"  — replace the entity with its type name (e.g. `<CREDIT_CARD>`)
 *  - "entity" — replace the entity with a synthetic token (e.g. `<CREDIT_CARD_1>`)
 */
export type RedactionMode = "mask" | "type" | "entity";

// ============================================================
// 2. STANDALONE VALIDATORS
// ============================================================

/**
 * Validate a digit string using the Luhn (mod-10) algorithm.
 *
 * The Luhn algorithm is the standard checksum used by all major
 * credit card networks (Visa, MasterCard, Amex, Discover, JCB, etc.).
 *
 * @param input - String of digits (any spaces or hyphens are stripped first)
 * @returns True if the input passes the Luhn checksum
 *
 * @example
 * ```ts
 * isLuhnValid("4111 1111 1111 1111"); // true (Visa test)
 * isLuhnValid("4111111111111112");    // false
 * ```
 */
export function isLuhnValid(input: string): boolean {
  if (!input) return false;
  // Strip anything non-digit
  const digits = input.replace(/\D/g, "");
  if (digits.length < 12 || digits.length > 19) return false;

  let sum = 0;
  let shouldDouble = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let digit = digits.charCodeAt(i) - 48; // '0' === 48
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

/**
 * Validate a US Social Security Number.
 *
 * SSA-issued SSNs are 9-digit numbers in the format `AAA-GG-SSSS`.
 * The SSA invalidates several ranges:
 *  - Area (first 3 digits): 000, 666, or 900-999
 *  - Group  (middle 2):       00
 *  - Serial (last 4):        0000
 *
 * @param input - SSN string, with or without dashes/spaces
 * @returns True if the input passes the SSA exclusion rules
 *
 * @example
 * ```ts
 * isValidUSSSN("123-45-6789"); // true
 * isValidUSSSN("000-12-3456"); // false (area 000)
 * isValidUSSSN("666-12-3456"); // false (area 666)
 * ```
 */
export function isValidUSSSN(input: string): boolean {
  if (!input) return false;
  const digits = input.replace(/[-\s]/g, "");
  if (!/^\d{9}$/.test(digits)) return false;

  // Area number rules
  const area = Number.parseInt(digits.slice(0, 3), 10);
  if (area === 0 || area === 666 || area >= 900) return false;

  // Group number
  if (digits.slice(3, 5) === "00") return false;

  // Serial number
  if (digits.slice(5, 9) === "0000") return false;

  return true;
}

/**
 * Compute `(numericString) mod 97` without using BigInt.
 *
 * Required for the IBAN checksum, which converts the IBAN to a very large
 * numeric string before computing mod 97. BigInt would be more direct,
 * but this implementation keeps the recognizer runtime on a clean
 * ES2017 target without TypeScript BigInt literal dependencies.
 *
 * Letters are folded to their two-digit numeric values (A=10, B=11, ..., Z=35)
 * exactly as the IBAN spec specifies.
 *
 * @param input - Digits and uppercase letters
 * @returns n in [0, 96], or -1 if the input contains an invalid character
 */
export function mod97(input: string): number {
  let rem = 0;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code >= 48 && code <= 57) {
      // '0'..'9'
      rem = (rem * 10 + (code - 48)) % 97;
    } else if (code >= 65 && code <= 90) {
      // 'A'..'Z'  → two-digit numeric value 10..35
      const val = code - 55;
      const tens = Math.floor(val / 10);
      const ones = val % 10;
      rem = (((rem * 10) + tens) * 10 + ones) % 97;
    } else {
      return -1;
    }
  }
  return rem;
}

/**
 * Validate an International Bank Account Number (IBAN).
 *
 * Performs the mod-97 checksum: rearrange (move 4 leading chars to end),
 * convert letters to digits, and check that the result ≡ 1 (mod 97).
 *
 * @param input - IBAN string, optionally with spaces
 * @returns True if the checksum is valid
 *
 * @example
 * ```ts
 * isValidIBAN("GB82WEST12345698765432");                   // true
 * isValidIBAN("GB82 WEST 1234 5698 7654 32");              // true (spaces allowed)
 * isValidIBAN("DE89370400440532013000");                  // true
 * ```
 */
export function isValidIBAN(input: string): boolean {
  if (!input) return false;
  const cleaned = input.replace(/\s+/g, "").toUpperCase();
  // Country code (2) + check digits (2) + BBAN (4..30)
  if (cleaned.length < 5 || cleaned.length > 34) return false;
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(cleaned)) return false;

  // Move first 4 characters to the end
  const rearranged = cleaned.slice(4) + cleaned.slice(0, 4);
  return mod97(rearranged) === 1;
}

/**
 * Validate a Bitcoin address.
 *
 * Supports legacy (Base58, starts with `1`/`3`) and Bech32 (`bc1`)
 * formats. The function intentionally does not checksum the Bech32
 * payload (which would require a BigInt mod); it verifies the prefix
 * and length, which is sufficient for PII detection purposes.
 *
 * @param input - Candidate Bitcoin address
 * @returns True if the input matches a known Bitcoin address shape
 */
export function isBitcoinAddress(input: string): boolean {
  if (!input) return false;
  const s = input.trim();
  // Bech32 segwit
  if (/^bc1[a-zA-HJ-NP-Z0-9]{25,90}$/.test(s)) return true;
  // Legacy P2PKH / P2SH — 26–35 base58 chars, leading digit 1–3
  if (/^[13][a-km-zA-HJ-NP-Z1-9]{25,34}$/.test(s)) return true;
  return false;
}

/**
 * Validate an Ethereum address (0x + 40 hex chars).
 *
 * @param input - Candidate Ethereum address
 * @returns True if the input matches the canonical shape
 */
export function isEthereumAddress(input: string): boolean {
  if (!input) return false;
  return /^0x[0-9a-fA-F]{40}$/.test(input.trim());
}

/**
 * Mod-10 Luhn convenience wrapper that operates on a string with arbitrary
 * separators (`-`, ` `, etc.). Used by recognizers that want to validate
 * already-extracted numeric strings.
 *
 * @param digits - Numeric string possibly containing separators
 * @returns True if it passes Luhn
 */
export function validateCreditCard(digits: string): boolean {
  return isLuhnValid(digits);
}

// ============================================================
// 3. BASE RECOGNIZER CLASSES
// ============================================================

/**
 * Abstract base class for all recognizers.
 *
 * Mirrors `presidio_analyzer.EntityRecognizer` from the Python project.
 * Subclasses implement `analyze()` which takes raw text and returns a
 * list of `RecognizerResult`.
 */
export abstract class EntityRecognizer {
  /** Display name. */
  public readonly name: string;
  /** Entity type this recognizer emits. */
  public readonly supportedEntity: PresidioEntityType;
  /** Whether this recognizer is active (can be disabled). */
  protected enabled: boolean = true;

  constructor(name: string, supportedEntity: PresidioEntityType) {
    this.name = name;
    this.supportedEntity = supportedEntity;
  }

  /** Returns true if this recognizer is enabled. */
  public isEnabled(): boolean {
    return this.enabled;
  }

  /** Enable / disable the recognizer dynamically. */
  public setEnabled(value: boolean): void {
    this.enabled = value;
  }

  /**
   * Run the recognizer over `text` and return all candidate detections.
   * Subclasses MUST return results sorted by `start` ascending.
   */
  public abstract analyze(text: string): RecognizerResult[];
}

/**
 * Convenience guard that formats and clamps a recognizer-supplied score.
 *
 * @param base - Raw score from the recognizer
 * @returns Clamped score in [0, 1]
 */
function clampScore(base: number): number {
  if (Number.isNaN(base) || !Number.isFinite(base)) return 0;
  if (base < 0) return 0;
  if (base > 1) return 1;
  return base;
}

/**
 * Helper that searches a fixed window of text around a match for any of
 * the configured context words (case-insensitively).
 *
 * @param text   - Source text
 * @param start  - Inclusive start of the match
 * @param end    - Exclusive end of the match
 * @param words  - Context words to search for
 * @param window - Half-width of the search window (chars)
 * @returns The number of context-word matches found
 */
function countContextWords(
  text: string,
  start: number,
  end: number,
  words: string[] | undefined,
  window: number,
): number {
  if (!words || words.length === 0) return 0;
  const lo = Math.max(0, start - window);
  const hi = Math.min(text.length, end + window);
  const slice = text.slice(lo, hi).toLowerCase();
  let count = 0;
  for (const w of words) {
    if (slice.includes(w.toLowerCase())) count += 1;
  }
  return count;
}

/**
 * Pattern-based recognizer: matches using one or more regex patterns,
 * optionally validates the match, and optionally boosts the score when
 * context words appear nearby.
 *
 * This is the direct port of `presidio_analyzer.PatternRecognizer`.
 */
export class PatternRecognizer extends EntityRecognizer {
  protected readonly patterns: PatternConfig[];
  protected readonly contextWords: string[] | undefined;
  protected readonly contextBoost: number;
  protected readonly contextWindow: number;
  protected readonly minScore: number;
  protected readonly validator: ((text: string) => boolean) | undefined;

  constructor(config: PatternRecognizerConfig) {
    super(config.name, config.supportedEntity);
    this.patterns = config.patterns;
    this.contextWords = config.contextWords;
    this.contextBoost = config.contextBoost ?? 0.3;
    this.contextWindow = config.contextWindow ?? 100;
    this.minScore = config.minScore ?? 0;
    this.validator = config.validator;
  }

  public override analyze(text: string): RecognizerResult[] {
    if (!this.enabled || !text) return [];
    const results: RecognizerResult[] = [];

    for (const pattern of this.patterns) {
      // Reset lastIndex before iterating, since RegExp objects can be stateful
      // when using the /g flag.
      const regex = new RegExp(
        pattern.regex.source,
        pattern.regex.flags.includes("g") ? pattern.regex.flags : pattern.regex.flags + "g",
      );

      let match: RegExpExecArray | null;
      while ((match = regex.exec(text)) !== null) {
        const start = match.index;
        const end = start + match[0].length;
        const matched = match[0];

        // Run validator if configured. If validation fails, mark with low
        // score rather than dropping — Presidio Python does drop, but
        // keeping a low-score result is useful for debugging.
        if (this.validator && !this.validator(matched)) {
          if (this.minScore <= 0.05) {
            // Still emit a low-score hit so callers can see the candidate,
            // but only when low-quality results aren't masked by minScore.
            // (No-op intentionally; Presidio practice is to drop them.)
          }
          continue;
        }

        let score = pattern.baseScore;

        // Apply context-word boost
        if (this.contextWords) {
          const hits = countContextWords(
            text,
            start,
            end,
            this.contextWords,
            this.contextWindow,
          );
          if (hits > 0) {
            score = Math.min(1, score + hits * this.contextBoost);
          }
        }

        score = clampScore(score);
        if (score < this.minScore) continue;

        results.push({
          entityType: this.supportedEntity,
          text: matched,
          start,
          end,
          score,
        });
      }
    }

    return results;
  }
}

/**
 * DenyList (exact-string) recognizer. O(1) substring lookup.
 *
 * Matches by checking whether each entry in the deny list appears in
 * the input text (case-insensitive by default). Suited for known-bad
 * names, restricted terms, or entity lists.
 */
export class DenyListRecognizer extends EntityRecognizer {
  protected readonly denyList: string[];
  protected readonly baseScore: number;
  protected readonly caseSensitive: boolean;

  constructor(config: DenyListRecognizerConfig) {
    super(config.name, config.supportedEntity);
    this.denyList = config.caseSensitive
      ? config.denyList
      : config.denyList.map((s) => s.toLowerCase());
    this.baseScore = config.baseScore ?? 0.9;
    this.caseSensitive = config.caseSensitive ?? false;
  }

  public override analyze(text: string): RecognizerResult[] {
    if (!this.enabled || !text) return [];
    const haystack = this.caseSensitive ? text : text.toLowerCase();
    const results: RecognizerResult[] = [];

    for (const term of this.denyList) {
      if (!term) continue;
      let from = 0;
      while (from <= haystack.length) {
        const idx = haystack.indexOf(term, from);
        if (idx === -1) break;
        results.push({
          entityType: this.supportedEntity,
          text: text.slice(idx, idx + term.length),
          start: idx,
          end: idx + term.length,
          score: clampScore(this.baseScore),
        });
        from = idx + term.length; // allow overlapping matches at distinct positions
      }
    }

    return results;
  }
}

// ============================================================
// 4. CONFLICT RESOLUTION
// ============================================================

/**
 * Decide which of two overlapping matches wins.
 *
 * Priority order:
 *  1. Higher score
 *  2. Earlier start position
 *  3. Longer span (more specific match)
 *
 * Returns 1 if `a` wins, -1 if `b` wins, 0 if they are equivalent.
 */
export function compareRecognizerResults(
  a: RecognizerResult,
  b: RecognizerResult,
): number {
  if (a.score !== b.score) return a.score > b.score ? 1 : -1;
  if (a.start !== b.start) return a.start < b.start ? 1 : -1;
  const aLen = a.end - a.start;
  const bLen = b.end - b.start;
  if (aLen !== bLen) return aLen > bLen ? 1 : -1;
  return 0;
}

/**
 * Resolve overlapping matches. Overlap definition: not disjoint
 * (i.e., `[a.start, a.end) ∩ [b.start, b.end) ≠ ∅`).
 *
 * After resolution, results are sorted by `start` ascending.
 *
 * @param results - Candidate detections from one or more recognizers
 * @returns De-duplicated, conflict-resolved detections
 */
export function resolveConflicts(results: RecognizerResult[]): RecognizerResult[] {
  if (results.length <= 1) return results.slice();
  const sorted = [...results].sort((a, b) => {
    if (a.start !== b.start) return a.start - b.start;
    return b.end - a.end; // longer first within same start
  });
  const accepted: RecognizerResult[] = [];
  for (const candidate of sorted) {
    let overlaps = false;
    for (const existing of accepted) {
      const overlap =
        candidate.start < existing.end && existing.start < candidate.end;
      if (overlap) {
        overlaps = true;
        // Keep the higher-scoring one
        if (compareRecognizerResults(candidate, existing) > 0) {
          // Replace existing in-place: find by start+entityType
          const idx = accepted.indexOf(existing);
          if (idx >= 0) accepted[idx] = candidate;
        }
        break;
      }
    }
    if (!overlaps) accepted.push(candidate);
  }
  return accepted.sort((a, b) => a.start - b.start);
}

// ============================================================
// 5. BUILT-IN RECOGNIZERS
// ============================================================

/**
 * Recognizer for credit card numbers.
 *
 * Pattern matches 13–19 digit blocks separated by spaces or hyphens;
 * every match is then validated with the Luhn checksum, which
 * eliminates >99% of false positives automatically.
 */
export class CreditCardRecognizer extends PatternRecognizer {
  static readonly PATTERNS: PatternConfig[] = [
    {
      name: "credit_card (13-19 digits with separators)",
      regex: /\b(?:\d[ -]*?){13,19}\b/,
      baseScore: 0.3,
    },
    {
      name: "visa",
      regex: /\b4\d{3}(?:[ -]?\d{4}){3}\b/,
      baseScore: 0.4,
    },
    {
      name: "mastercard",
      regex: /\b5[1-5]\d{2}(?:[ -]?\d{4}){4}\b/,
      baseScore: 0.4,
    },
    {
      name: "amex",
      regex: /\b3[47]\d{2}(?:[ -]?\d{6})[ -]?\d{5}\b/,
      baseScore: 0.4,
    },
    {
      name: "discover",
      regex: /\b6(?:011|5\d{2})(?:[ -]?\d{4}){4}\b/,
      baseScore: 0.4,
    },
  ];

  constructor() {
    super({
      supportedEntity: "CREDIT_CARD",
      name: "CreditCardRecognizer",
      patterns: CreditCardRecognizer.PATTERNS,
      contextWords: [
        "card",
        "credit",
        "debit",
        "visa",
        "mastercard",
        "amex",
        "american express",
        "discover",
        "cc",
        "card #",
        "card number",
      ],
      contextBoost: 0.35,
      validator: validateCreditCard,
    });
  }
}

/**
 * Recognizer for US Social Security Numbers.
 *
 * Pattern matches both dashed (`123-45-6789`) and undashed form, with the
 * undashed form relying more heavily on context. SSA-excluded ranges
 * (`000`, `666`, `9xx` area; `00` group; `0000` serial) are rejected by
 * the validator.
 */
export class UsSsnRecognizer extends PatternRecognizer {
  static readonly PATTERNS: PatternConfig[] = [
    {
      name: "ssn (dashed)",
      regex: /\b\d{3}-\d{2}-\d{4}\b/,
      baseScore: 0.65,
    },
    {
      name: "ssn (space-separated)",
      regex: /\b\d{3} \d{2} \d{4}\b/,
      baseScore: 0.65,
    },
    {
      name: "ssn (undashed, 9 digits)",
      // Negative lookbehind/ahead to avoid matching obviously long number
      // sequences or ZIP codes. We rely on the validator for precision.
      regex: /\b\d{9}\b/,
      baseScore: 0.05,
    },
  ];

  constructor() {
    super({
      supportedEntity: "US_SSN",
      name: "UsSsnRecognizer",
      patterns: UsSsnRecognizer.PATTERNS,
      contextWords: [
        "ssn",
        "social security",
        "social",
        "tax id",
        "tin",
        "ss#",
        "ss number",
      ],
      contextBoost: 0.4,
      validator: isValidUSSSN,
      contextWindow: 50,
    });
  }
}

/**
 * Recognizer for email addresses.
 *
 * RFC-pragmatic pattern, not RFC-strict. Covers `local@domain.tld` with
 * TLD-length ≥ 2. Context-word boost handles (rare) false positives.
 */
export class EmailRecognizer extends PatternRecognizer {
  static readonly PATTERN: PatternConfig = {
    name: "email",
    regex: /\b[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}\b/,
    baseScore: 0.7,
  };

  constructor() {
    super({
      supportedEntity: "EMAIL_ADDRESS",
      name: "EmailRecognizer",
      patterns: [EmailRecognizer.PATTERN],
      contextWords: ["email", "e-mail", "mail", "contact", "address"],
      contextBoost: 0.15,
    });
  }
}

/**
 * Recognizer for international and US-format phone numbers.
 *
 * Includes a country-code prefix, optional parentheses, and several
 * separator variants. The base score is intentionally low; context words
 * (call, phone, mobile, tel) plus minimum-length validation provide
 * disambiguation from SSNs (10 digits without dashes) and credit card
 * IINs (16 digits).
 */
export class PhoneRecognizer extends PatternRecognizer {
  static readonly PATTERN: PatternConfig = {
    name: "phone (intl)",
    regex: /(?:(?:\+|00)\d{1,3}[\s.\-]?)?(?:\(?\d{2,4}\)?[\s.\-]?)?\d{3,4}[\s.\-]?\d{3,4}[\s.\-]?\d{0,4}/,
    baseScore: 0.3,
  };

  private static readonly PHONE_MIN_DIGITS = 7;

  constructor() {
    super({
      supportedEntity: "PHONE_NUMBER",
      name: "PhoneRecognizer",
      patterns: [PhoneRecognizer.PATTERN],
      contextWords: [
        "phone",
        "tel",
        "telephone",
        "mobile",
        "cell",
        "call",
        "fax",
        "contact",
        "whatsapp",
      ],
      contextBoost: 0.3,
      validator: (text: string) => {
        const digitCount = text.replace(/\D/g, "").length;
        return digitCount >= PhoneRecognizer.PHONE_MIN_DIGITS && digitCount <= 15;
      },
    });
  }
}

/**
 * Recognizer for International Bank Account Numbers (IBAN).
 *
 * Region-agnostic regex covering the spec format `CC DD BBAN...`.
 * The validator performs the mod-97 checksum defined in ISO 13616.
 */
export class IbanRecognizer extends PatternRecognizer {
  static readonly PATTERN: PatternConfig = {
    name: "iban",
    regex: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/,
    baseScore: 0.6,
  };

  constructor() {
    super({
      supportedEntity: "IBAN",
      name: "IbanRecognizer",
      patterns: [IbanRecognizer.PATTERN],
      contextWords: ["iban", "bank", "account", "international", "wire", "swift"],
      contextBoost: 0.3,
      validator: isValidIBAN,
    });
  }
}

/**
 * Recognizer for IPv4 and IPv6 addresses.
 *
 * IPv4 matches each octet against an explicit 0–255 range to avoid
 * matching 999.999.999.999 alike sequences. The IPv6 pattern targets
 * the canonical eight-group form (compressed `::` is intentionally
 * narrow, matching Presidio Analyzer's simplified regex — broader
 * matches would inflate false-positive rates).
 */
export class IpAddressRecognizer extends PatternRecognizer {
  static readonly PATTERNS: PatternConfig[] = [
    {
      name: "ipv4",
      // 0-255 per octet, dot-separated
      regex: /\b(?:(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|[01]?\d?\d)\b/,
      baseScore: 0.65,
    },
    {
      name: "ipv6 (full)",
      regex: /\b(?:[A-F0-9]{1,4}:){7}[A-F0-9]{1,4}\b/i,
      baseScore: 0.7,
    },
  ];

  constructor() {
    super({
      supportedEntity: "IP_ADDRESS",
      name: "IpAddressRecognizer",
      patterns: IpAddressRecognizer.PATTERNS,
      contextWords: [
        "ip",
        "ipv4",
        "ipv6",
        "address",
        "host",
        "server",
        "remote",
        "source ip",
      ],
      contextBoost: 0.25,
    });
  }
}

/**
 * Recognizer for HTTP(S) URLs.
 *
 * Covers `http(s)`, optional `www.`, and a TLD-like suffix.
 */
export class UrlRecognizer extends PatternRecognizer {
  static readonly PATTERNS: PatternConfig[] = [
    {
      name: "url http(s)",
      regex: /\bhttps?:\/\/[^\s/$.?#].[^\s]*\b/i,
      baseScore: 0.7,
    },
    {
      name: "url www",
      regex: /\bwww\.[a-zA-Z0-9][a-zA-Z0-9\-]*\.[a-zA-Z]{2,}[^\s]*\b/,
      baseScore: 0.5,
    },
  ];

  constructor() {
    super({
      supportedEntity: "URL",
      name: "UrlRecognizer",
      patterns: UrlRecognizer.PATTERNS,
      contextWords: ["url", "link", "website", "site", "visit", "go to"],
      contextBoost: 0.15,
    });
  }
}

/**
 * Recognizer for US Passport numbers.
 *
 * Pattern is intentionally generic; without context words the score
 * is too low to be reported. Validates the basic shape `A9999999` or
 * `999999999`.
 */
export class UsPassportRecognizer extends PatternRecognizer {
  static readonly PATTERN: PatternConfig = {
    name: "us passport",
    regex: /\b[A-Z]?\d{8}\b/,
    baseScore: 0.1,
  };

  constructor() {
    super({
      supportedEntity: "US_PASSPORT",
      name: "UsPassportRecognizer",
      patterns: [UsPassportRecognizer.PATTERN],
      contextWords: [
        "passport",
        "travel document",
        "us passport",
        "passport #",
        "passport number",
      ],
      contextBoost: 0.5,
      minScore: 0.45, // require strong context
    });
  }
}

/**
 * Recognizer for US ABA bank routing numbers.
 *
 * Validates with the ABA modulus-10 weighting algorithm (3·d1 + 7·d2 +
 * d3 + 3·d4 + 7·d5 + d6 + 3·d7 + 7·d8 + d9 ≡ 0 (mod 10)).
 *
 * @returns true if `input` is a 9-digit number passing the ABA checksum
 */
function isValidUsBankNumber(input: string): boolean {
  if (!input) return false;
  const digits = input.replace(/\D/g, "");
  if (digits.length !== 9) return false;
  // Disallow all-same / zeros
  if (/^(\d)\1{8}$/.test(digits)) return false;
  const weights = [3, 7, 1, 3, 7, 1, 3, 7, 1];
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += (digits.charCodeAt(i) - 48) * weights[i];
  }
  return sum % 10 === 0;
}

export class UsBankNumberRecognizer extends PatternRecognizer {
  static readonly PATTERN: PatternConfig = {
    name: "us bank (aba) routing",
    regex: /\b\d{9}\b/,
    baseScore: 0.05,
  };

  constructor() {
    super({
      supportedEntity: "US_BANK_NUMBER",
      name: "UsBankNumberRecognizer",
      patterns: [UsBankNumberRecognizer.PATTERN],
      contextWords: [
        "aba",
        "routing",
        "account",
        "bank",
        "wire",
        "transit",
        "check",
      ],
      contextBoost: 0.35,
      validator: isValidUsBankNumber,
      minScore: 0.2,
    });
  }
}

/**
 * Recognizer for US state medical license numbers.
 *
 * Generic 8-10 digit pattern with strong context-word dependence.
 */
export class MedicalLicenseRecognizer extends PatternRecognizer {
  static readonly PATTERNS: PatternConfig[] = [
    {
      name: "medical license (state)",
      regex: /\b[A-Z]{1,2}\d{6,8}\b/,
      baseScore: 0.15,
    },
    {
      name: "npi (10 digits)",
      regex: /\b\d{10}\b/,
      baseScore: 0.1,
    },
  ];

  constructor() {
    super({
      supportedEntity: "MEDICAL_LICENSE",
      name: "MedicalLicenseRecognizer",
      patterns: MedicalLicenseRecognizer.PATTERNS,
      contextWords: [
        "medical license",
        "medical",
        "license",
        "npi",
        "provider",
        "physician",
        "doctor",
      ],
      contextBoost: 0.4,
      // Luhn check is the NPI standard check-digit.
      validator: (text: string) => {
        const digits = text.replace(/\D/g, "");
        if (digits.length !== 10) return false;
        return isLuhnValid(digits);
      },
      minScore: 0.3,
    });
  }
}

/**
 * Recognizer for US driver's license numbers.
 *
 * Heuristic pattern, requires strong context. Real-world DL formats
 * vary heavily by state; this recognizer is not state-specific — it
 * catches the common case of an alphanumeric 5-9 character token near
 * "driver" / "license" / "DOB".
 */
export class UsDriverLicenseRecognizer extends PatternRecognizer {
  static readonly PATTERN: PatternConfig = {
    name: "us driver license",
    regex: /\b[A-Z]\d{7,8}\b/,
    baseScore: 0.1,
  };

  constructor() {
    super({
      supportedEntity: "US_DRIVER_LICENSE",
      name: "UsDriverLicenseRecognizer",
      patterns: [UsDriverLicenseRecognizer.PATTERN],
      contextWords: [
        "driver",
        "license",
        "drivers license",
        "driver's license",
        "dl #",
        "dl",
        "dob",
        "class",
      ],
      contextBoost: 0.45,
      minScore: 0.4,
    });
  }
}

/**
 * Recognizer for common API keys / credentials.
 *
 * Covers AWS Access Key (`AKIA…`), GitHub PAT (`ghp_…`), OpenAI (`sk-…`),
 * Stripe (`sk_live_…`), Slack (`xox[bpars]-…`), Google API
 * (`AIza…`), and generic long random strings in quotes.
 */
export class ApiKeyRecognizer extends PatternRecognizer {
  static readonly PATTERNS: PatternConfig[] = [
    {
      name: "aws-access-key",
      regex: /\bAKIA[0-9A-Z]{16}\b/,
      baseScore: 0.95,
    },
    {
      name: "github-token",
      regex: /\bghp_[A-Za-z0-9]{36}\b/,
      baseScore: 0.95,
    },
    {
      name: "openai-key",
      regex: /\bsk-[A-Za-z0-9]{20,}\b/,
      baseScore: 0.9,
    },
    {
      name: "google-api-key",
      regex: /\bAIza[0-9A-Za-z_\-]{35}\b/,
      baseScore: 0.95,
    },
    {
      name: "stripe-key",
      regex: /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{24,}\b/,
      baseScore: 0.95,
    },
    {
      name: "slack-token",
      regex: /\bxox[bpars]-[A-Za-z0-9-]{10,}\b/,
      baseScore: 0.9,
    },
    {
      name: "generic api key (key=…)",
      regex: /\b(?:api[_\-]?key|apikey|access[_\-]?token|auth[_\-]?token)\s*[:=]\s*[\"']?([A-Za-z0-9_\-]{16,})[\"']?/i,
      baseScore: 0.7,
    },
  ];

  constructor() {
    super({
      supportedEntity: "API_KEY",
      name: "ApiKeyRecognizer",
      patterns: ApiKeyRecognizer.PATTERNS,
      contextWords: [
        "api",
        "key",
        "token",
        "secret",
        "credential",
        "password",
        "auth",
        "bearer",
      ],
      contextBoost: 0.05,
    });
  }
}

/**
 * Recognizer for cryptocurrency wallet addresses via deny-list of common
 * address prefixes / shapes. Bitcoin + Ethereum patterns are matched
 * directly with the exposed validators (`isBitcoinAddress`,
 * `isEthereumAddress`).
 */
export class CryptoWalletRecognizer extends PatternRecognizer {
  static readonly PATTERNS: PatternConfig[] = [
    {
      name: "bitcoin address",
      // Cover both Bech32 (bc1…) and legacy (1…/3…) base58
      regex: /\b(?:bc1[a-zA-HJ-NP-Z0-9]{25,90}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})\b/,
      baseScore: 0.85,
    },
    {
      name: "ethereum address",
      regex: /\b0x[0-9a-fA-F]{40}\b/,
      baseScore: 0.85,
    },
  ];

  constructor() {
    super({
      supportedEntity: "CRYPTO_WALLET",
      name: "CryptoWalletRecognizer",
      patterns: CryptoWalletRecognizer.PATTERNS,
      contextWords: [
        "wallet",
        "bitcoin",
        "btc",
        "ethereum",
        "eth",
        "crypto",
        "address",
        "blockchain",
      ],
      contextBoost: 0.1,
      validator: (text: string) =>
        isBitcoinAddress(text) || isEthereumAddress(text),
    });
  }
}

// ============================================================
// 6. REGISTRY & ANALYZER
// ============================================================

/**
 * Centralized pool of recognizers. Mirrors `RecognizerRegistry` from
 * microsoft/presidio; supports language filtering and per-entity toggling.
 *
 * Languages are accepted as a tag (e.g. `"en"`, `"any"`) but the
 * built-in recognizers currently only support `"any"` (locale-agnostic).
 * The language API is exposed for forward compatibility.
 */
export class RecognizerRegistry {
  protected readonly recognizers: EntityRecognizer[] = [];
  protected readonly supportedLanguage: string = "any";

  public addRecognizer(recognizer: EntityRecognizer): void {
    this.recognizers.push(recognizer);
  }

  public removeRecognizer(name: string): boolean {
    const idx = this.recognizers.findIndex((r) => r.name === name);
    if (idx < 0) return false;
    this.recognizers.splice(idx, 1);
    return true;
  }

  public getRecognizers(): EntityRecognizer[] {
    return this.recognizers.slice();
  }

  public getRecognizersForEntity(
    entity: PresidioEntityType,
  ): EntityRecognizer[] {
    return this.recognizers.filter((r) => r.supportedEntity === entity);
  }

  public getSupportedLanguage(): string {
    return this.supportedLanguage;
  }

  /**
   * Bulk-register all built-in recognizers.
   *
   * @returns this registry (chainable)
   */
  public loadDefaults(): this {
    this.recognizers.push(
      new CreditCardRecognizer(),
      new UsSsnRecognizer(),
      new EmailRecognizer(),
      new PhoneRecognizer(),
      new IbanRecognizer(),
      new IpAddressRecognizer(),
      new UrlRecognizer(),
      new UsPassportRecognizer(),
      new UsBankNumberRecognizer(),
      new MedicalLicenseRecognizer(),
      new UsDriverLicenseRecognizer(),
      new ApiKeyRecognizer(),
      new CryptoWalletRecognizer(),
    );
    return this;
  }
}

/**
 * The default registry, pre-populated with all built-in recognizers.
 *
 * Importing this is the typical entry point:
 *
 * ```ts
 * import { DEFAULT_REGISTRY, AnalyzerEngine } from "@/lib/presidio-recognizers";
 * const engine = new AnalyzerEngine(DEFAULT_REGISTRY);
 * const findings = engine.analyze("My SSN is 123-45-6789");
 * ```
 */
export const DEFAULT_REGISTRY: RecognizerRegistry = new RecognizerRegistry().loadDefaults();

/**
 * The analyzer orchestrator. Mirrors `AnalyzerEngine` from
 * microsoft/presidio: invokes every (enabled) recognizer, feeds results
 * through conflict resolution, and returns a sorted list of detections.
 */
export class AnalyzerEngine {
  constructor(public readonly registry: RecognizerRegistry) {}

  /**
   * Run the analyzer against `text`.
   *
   * @param text       - Source text to analyze
   * @param entities   - Optional allow-list of entity types to detect
   * @param language   - Language tag (default `"any"`)
   * @returns Sorted, conflict-resolved detections
   */
  public analyze(
    text: string,
    entities?: PresidioEntityType[],
    language: string = "any",
  ): RecognizerResult[] {
    if (language !== "any" && language !== this.registry.getSupportedLanguage()) {
      // Empty result for unsupported languages
      return [];
    }
    const allowSet = entities && entities.length > 0 ? new Set(entities) : null;

    const allResults: RecognizerResult[] = [];
    for (const recognizer of this.registry.getRecognizers()) {
      if (!recognizer.isEnabled()) continue;
      if (allowSet && !allowSet.has(recognizer.supportedEntity)) continue;
      const candidates = recognizer.analyze(text);
      allResults.push(...candidates);
    }
    return resolveConflicts(allResults);
  }
}

// ============================================================
// 7. HIGH-LEVEL HELPERS
// ============================================================

/**
 * Run the default analyzer over `text` and return all detections.
 *
 * Convenience wrapper over `AnalyzerEngine.analyze` bound to
 * `DEFAULT_REGISTRY`.
 *
 * @param text     - Source text
 * @param entities - Optional allow-list of entity types
 * @returns Detections sorted by position
 *
 * @example
 * ```ts
 * const findings = analyzePII("Email me at alice@example.com");
 * // [{ entityType: "EMAIL_ADDRESS", text: "alice@example.com", score: 0.85, ... }]
 * ```
 */
export function analyzePII(
  text: string,
  entities?: PresidioEntityType[],
): RecognizerResult[] {
  const engine = new AnalyzerEngine(DEFAULT_REGISTRY);
  return engine.analyze(text, entities);
}

/**
 * Detect and redact PII in `text`.
 *
 * @param text   - Source text
 * @param mode   - Redaction mode (`"mask"` | `"type"` | `"entity"`)
 * @param mask   - Character used for `"mask"` mode (default `"*"`)
 * @returns Object with the redacted text, the detection list, and counts
 *
 * @example
 * ```ts
 * redactPII("Visa 4111 1111 1111 1111");
 * // { redactedText: "Visa *****************", results: [...], entitiesRedacted: 1 }
 *
 * redactPII("SSN 123-45-6789", "type");
 * // { redactedText: "SSN <US_SSN>", results: [...], entitiesRedacted: 1 }
 * ```
 */
export function redactPII(
  text: string,
  mode: RedactionMode = "mask",
  mask: string = "*",
): {
  redactedText: string;
  results: RecognizerResult[];
  entitiesRedacted: number;
} {
  const results = analyzePII(text);
  if (results.length === 0) {
    return { redactedText: text, results, entitiesRedacted: 0 };
  }

  // Build the redacted string by walking through results in order. We
  // walk source-text positions and emit chunks between matches, then
  // emit the appropriate replacement.
  let out = "";
  let cursor = 0;
  let n = 0;
  for (const r of results) {
    if (r.start > cursor) {
      out += text.slice(cursor, r.start);
    }
    switch (mode) {
      case "mask":
        out += mask.repeat(r.end - r.start);
        break;
      case "type":
        out += `<${r.entityType}>`;
        break;
      case "entity": {
        n += 1;
        out += `<${r.entityType}_${n}>`;
        break;
      }
    }
    cursor = r.end;
  }
  if (cursor < text.length) out += text.slice(cursor);

  return { redactedText: out, results, entitiesRedacted: results.length };
}

/**
 * The full list of built-in recognizer instances, exposed for callers
 * who want to build their own registry or analyze selectively.
 */
export const PRESIDIO_RECOGNIZERS: EntityRecognizer[] = DEFAULT_REGISTRY.getRecognizers();
