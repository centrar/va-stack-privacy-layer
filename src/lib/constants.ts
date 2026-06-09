/**
 * Constants for privacy layer configuration
 */

/**
 * Sensitivity thresholds for privacy level determination
 * Higher scores indicate more sensitive content requiring stronger privacy
 */
export const SENSITIVITY_THRESHOLDS = {
  MAXIMUM: 75,  // Medical, financial, legal, classified
  HIGH: 55,     // Business strategy, internal docs
  MEDIUM: 35,   // Sensitive but not critical
  STANDARD: 15, // Analytics, aggregations
  LOW: 0,       // Public data, general tasks
} as const;

/**
 * Input validation limits
 */
export const INPUT_LIMITS = {
  MAX_REQUEST_LENGTH: 10000,   // Maximum characters in request
  MAX_DATA_LENGTH: 100000,     // Maximum characters in data
} as const;

/**
 * Rate limiting configuration
 */
export const RATE_LIMITS = {
  REQUESTS_PER_MINUTE: 10,     // Maximum requests per minute per user
  BURST_ALLOWANCE: 3,          // Additional requests allowed in burst
} as const;

/**
 * Watermark configuration
 */
export const WATERMARK_CONFIG = {
  TIMESTAMP_BITS: 48,          // Bits for timestamp encoding
  LEVEL_BITS: 3,               // Bits for privacy level
  HASH_BITS: 16,               // Bits for query hash
  FINGERPRINT_BITS: 8,         // Bits for user fingerprint
  TOTAL_BITS: 75,              // Total bits encoded
} as const;

/**
 * Synthetic data pool sizes
 */
export const SYNTHETIC_POOLS = {
  NAMES: 15,                   // Number of synthetic names
  ORGANIZATIONS: 8,            // Number of synthetic organizations
  LOCATIONS: 8,                // Number of synthetic locations
} as const;
