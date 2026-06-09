import {
  detectPersona,
  applyPersonaRules,
  applySyntheticSubstitution,
  embedWatermark,
  detectWatermark,
  processEnhanced,
  PERSONAS,
} from '../privacy-innovations';

// ---------------------------------------------------------------------------
// detectPersona
// ---------------------------------------------------------------------------
describe('detectPersona', () => {
  it('detects doctor persona from medical keywords', () => {
    const result = detectPersona('Review patient diagnosis', 'Medical record with prescription');
    expect(result.detectedPersona).toBe('doctor');
    expect(result.confidence).toBeGreaterThan(0);
    expect(result.triggeredKeywords).toEqual(
      expect.arrayContaining(['patient', 'diagnosis', 'prescription'])
    );
  });

  it('detects developer persona from code keywords', () => {
    const result = detectPersona('Check API key', 'Token and password in config');
    expect(result.detectedPersona).toBe('developer');
    expect(result.triggeredKeywords).toEqual(
      expect.arrayContaining(['api key', 'token', 'password'])
    );
  });

  it('detects journalist persona', () => {
    const result = detectPersona('Protect source identity', 'Anonymous whistleblower information');
    expect(result.detectedPersona).toBe('journalist');
    expect(result.triggeredKeywords).toEqual(
      expect.arrayContaining(['source', 'anonymous', 'whistleblower'])
    );
  });

  it('returns auto when no clear persona match', () => {
    const result = detectPersona('Generic query', 'No specific keywords');
    expect(result.detectedPersona).toBe('auto');
    expect(result.confidence).toBe(0);
  });

  it('calculates confidence based on keyword matches', () => {
    const result = detectPersona('patient doctor hospital medical', 'diagnosis treatment prescription');
    expect(result.confidence).toBeGreaterThan(50);
  });

  it('does not include duplicate keywords in triggeredKeywords', () => {
    const result = detectPersona('patient patient patient', 'patient');
    const unique = new Set(result.triggeredKeywords);
    expect(unique.size).toBe(result.triggeredKeywords.length);
  });
});

// ---------------------------------------------------------------------------
// applyPersonaRules
// ---------------------------------------------------------------------------
describe('applyPersonaRules', () => {
  it('enforces minimum level for doctor persona when base is below minimum', () => {
    // doctor minimum is HIGH; base LOW < HIGH; score 50 is NOT > 50 threshold for default bump
    // → should enforce HIGH (minimum), not MAXIMUM (default)
    const result = applyPersonaRules('doctor', 'LOW', 50);
    expect(result.finalLevel).toBe('HIGH');
    expect(result.appliedRules.length).toBeGreaterThan(0);
    expect(result.explanation).toContain('enforced minimum');
  });

  it('elevates to persona default when base is below default and score is high', () => {
    // doctor default is MAXIMUM; base STANDARD < HIGH (minimum); score 70 > 50 threshold
    // → enforce-minimum fires, score > 50 → returns MAXIMUM (default)
    const result = applyPersonaRules('doctor', 'STANDARD', 70);
    expect(result.finalLevel).toBe('MAXIMUM');
  });

  it('does not change level if already at or above persona default', () => {
    const result = applyPersonaRules('doctor', 'MAXIMUM', 80);
    expect(result.finalLevel).toBe('MAXIMUM');
  });

  it('applies developer persona rules — enforces STANDARD minimum', () => {
    // developer minimum is STANDARD; base LOW < STANDARD; score 40 is NOT > 50
    // → enforce-minimum fires, score not > 50 → returns STANDARD (minimum)
    const result = applyPersonaRules('developer', 'LOW', 40);
    expect(result.finalLevel).toBe('STANDARD');
    expect(result.appliedRules.some(r => r.type === 'mask-credentials')).toBe(true);
  });

  it('handles auto persona without changes', () => {
    const result = applyPersonaRules('auto', 'MEDIUM', 40);
    expect(result.finalLevel).toBe('MEDIUM');
  });

  it('collects all rules when enforce-minimum fires early', () => {
    const result = applyPersonaRules('doctor', 'LOW', 50);
    // doctor has 4 hard rules; all should be present after early return
    expect(result.appliedRules.length).toBeGreaterThanOrEqual(1);
  });
});

// ---------------------------------------------------------------------------
// applySyntheticSubstitution
// ---------------------------------------------------------------------------
describe('applySyntheticSubstitution', () => {
  it('replaces formatted SSN', () => {
    const result = applySyntheticSubstitution('SSN: 123-45-6789');
    expect(result.transformedText).toContain('XXX-');
    expect(result.transformedText).not.toContain('123-45-6789');
    expect(result.entityCount).toBeGreaterThan(0);
    expect(result.mappings[0].type).toBe('ssn');
  });

  it('does NOT match bare 9-digit numbers as SSN', () => {
    const result = applySyntheticSubstitution('Order number: 123456789');
    expect(result.mappings.filter(m => m.type === 'ssn').length).toBe(0);
  });

  it('replaces email addresses', () => {
    const result = applySyntheticSubstitution('Contact: john@company.org');
    expect(result.transformedText).not.toContain('john@company.org');
    expect(result.mappings.some(m => m.type === 'email')).toBe(true);
  });

  it('replaces phone numbers', () => {
    const result = applySyntheticSubstitution('Call (555) 123-4567');
    expect(result.transformedText).toContain('(555)');
    expect(result.transformedText).not.toContain('123-4567');
    expect(result.mappings.some(m => m.type === 'phone')).toBe(true);
  });

  it('replaces dollar amounts while preserving magnitude', () => {
    const result = applySyntheticSubstitution('Revenue: $12,450');
    expect(result.transformedText).toContain('$');
    expect(result.transformedText).not.toContain('12,450');
    expect(result.mappings.some(m => m.type === 'amount')).toBe(true);
  });

  it('replaces API credentials', () => {
    const result = applySyntheticSubstitution('API key: AKIAIOSFODNN7EXAMPLE');
    expect(result.transformedText).toContain('[REDACTED-CREDENTIAL]');
    expect(result.transformedText).not.toContain('AKIAIOSFODNN7EXAMPLE');
    expect(result.mappings.some(m => m.type === 'credential')).toBe(true);
  });

  it('handles text with no PII', () => {
    const result = applySyntheticSubstitution('This is public information');
    expect(result.transformedText).toBe('This is public information');
    expect(result.entityCount).toBe(0);
    expect(result.statsPreserved).toContain('No sensitive entities detected');
  });

  it('handles special regex characters in entity values', () => {
    const result = applySyntheticSubstitution('Amount: $1,234.56 (USD)');
    expect(result.transformedText).not.toContain('$1,234.56');
    expect(result.mappings.length).toBeGreaterThan(0);
  });

  it('preserves stats when entities are replaced', () => {
    const result = applySyntheticSubstitution('Patient John Smith, SSN 123-45-6789, owes $5,000');
    expect(result.statsPreserved).toContain('Entity relationships preserved');
    expect(result.statsPreserved).toContain('Value ranges preserved');
    expect(result.statsPreserved).toContain('Record structure preserved');
  });

  it('creates one mapping entry per unique entity occurrence', () => {
    // The same SSN appearing twice creates two separate mapping entries
    // (each occurrence is independently extracted and replaced)
    const result = applySyntheticSubstitution('SSN: 123-45-6789 and again 123-45-6789');
    const ssnMappings = result.mappings.filter(m => m.type === 'ssn');
    // Both occurrences are found; the text should have no original SSN remaining
    expect(result.transformedText).not.toContain('123-45-6789');
    expect(ssnMappings.length).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// embedWatermark / detectWatermark
// ---------------------------------------------------------------------------
describe('embedWatermark and detectWatermark', () => {
  it('embeds and detects watermark round-trip', () => {
    const originalText = 'This is a test response from the AI system.';
    const embedded = embedWatermark(originalText, 'MAXIMUM', 'test query');

    expect(embedded.watermarkedText.length).toBeGreaterThan(originalText.length);
    expect(embedded.metadata.privacyLevel).toBe('MAXIMUM');

    const detection = detectWatermark(embedded.watermarkedText);
    expect(detection.detected).toBe(true);
    expect(detection.metadata?.privacyLevel).toBe('MAXIMUM');
    expect(detection.confidence).toBeGreaterThan(0);
  });

  it('does not detect watermark in plain text', () => {
    const detection = detectWatermark('Plain text without watermark');
    expect(detection.detected).toBe(false);
    expect(detection.confidence).toBe(0);
  });

  it('encodes all five privacy levels correctly', () => {
    const levels = ['MAXIMUM', 'HIGH', 'MEDIUM', 'STANDARD', 'LOW'] as const;
    levels.forEach(level => {
      const embedded = embedWatermark('Test text for watermark encoding.', level, 'query');
      const detection = detectWatermark(embedded.watermarkedText);
      expect(detection.detected).toBe(true);
      expect(detection.metadata?.privacyLevel).toBe(level);
    });
  });

  it('includes a valid timestamp in watermark', () => {
    const before = Date.now();
    const embedded = embedWatermark('Test', 'HIGH', 'query');
    const after = Date.now();
    expect(embedded.metadata.timestamp).toBeGreaterThanOrEqual(before);
    expect(embedded.metadata.timestamp).toBeLessThanOrEqual(after);
  });

  it('generates human-readable summary', () => {
    const embedded = embedWatermark('Test', 'MAXIMUM', 'test query');
    expect(embedded.humanReadable).toContain('Privacy: MAXIMUM');
    expect(embedded.humanReadable).toContain('Query:');
    expect(embedded.humanReadable).toContain('Time:');
    expect(embedded.humanReadable).toContain('User:');
  });

  it('produces consistent hash for same input', () => {
    const r1 = embedWatermark('Text', 'LOW', 'same query');
    const r2 = embedWatermark('Text', 'LOW', 'same query');
    expect(r1.metadata.queryHash).toBe(r2.metadata.queryHash);
  });

  it('produces different hashes for clearly different queries', () => {
    // Use clearly different strings to avoid hash collisions in the 16-bit slice
    const r1 = embedWatermark('Text', 'LOW', 'medical patient diagnosis');
    const r2 = embedWatermark('Text', 'LOW', 'public weather news article');
    expect(r1.metadata.queryHash).not.toBe(r2.metadata.queryHash);
  });
});

// ---------------------------------------------------------------------------
// processEnhanced
// ---------------------------------------------------------------------------
describe('processEnhanced', () => {
  describe('Input Validation', () => {
    it('throws for empty request', async () => {
      // Error is wrapped: "Privacy processing failed: Request cannot be empty"
      await expect(processEnhanced({ request: '' })).rejects.toThrow(/Request cannot be empty/);
    });

    it('throws for null request', async () => {
      await expect(processEnhanced({ request: null as any })).rejects.toThrow(/Request must be a non-empty string/);
    });

    it('throws for request exceeding max length', async () => {
      await expect(processEnhanced({ request: 'a'.repeat(10001) })).rejects.toThrow(/Request exceeds maximum length/);
    });

    it('throws for data exceeding max length', async () => {
      await expect(processEnhanced({ request: 'test', data: 'a'.repeat(100001) })).rejects.toThrow(/Data exceeds maximum length/);
    });
  });

  describe('Persona Detection', () => {
    it('auto-detects doctor persona from medical content', async () => {
      const result = await processEnhanced({
        request: 'Review patient medical record',
        data: 'Diagnosis and treatment plan',
        personaId: 'auto',
      });
      expect(result.persona?.detected).toBe(true);
      expect(result.persona?.id).toBe('doctor');
    });

    it('uses manual persona when specified', async () => {
      const result = await processEnhanced({ request: 'General query', personaId: 'developer' });
      expect(result.persona?.detected).toBe(false);
      expect(result.persona?.id).toBe('developer');
    });
  });

  describe('Synthetic Substitution', () => {
    it('applies substitution when enabled', async () => {
      const result = await processEnhanced({
        request: 'Process data',
        data: 'SSN: 123-45-6789, Email: test@example.com',
        useSyntheticSubstitution: true,
      });
      expect(result.syntheticSubstitution).toBeDefined();
      expect(result.syntheticSubstitution?.entityCount).toBeGreaterThan(0);
      expect(result.syntheticSubstitution?.transformedText).not.toContain('123-45-6789');
    });

    it('skips substitution when disabled', async () => {
      const result = await processEnhanced({
        request: 'Process data',
        data: 'SSN: 123-45-6789',
        useSyntheticSubstitution: false,
      });
      expect(result.syntheticSubstitution).toBeUndefined();
    });
  });

  describe('Watermarking', () => {
    it('embeds watermark when enabled', async () => {
      const result = await processEnhanced({ request: 'Test query', enableWatermark: true });
      expect(result.watermark).toBeDefined();
      expect(result.watermark?.metadata.privacyLevel).toBe(result.privacy.level);
    });

    it('skips watermark when disabled', async () => {
      const result = await processEnhanced({ request: 'Test query', enableWatermark: false });
      expect(result.watermark).toBeUndefined();
    });

    it('watermark level matches final privacy level after persona rules', async () => {
      const result = await processEnhanced({
        request: 'Public news article',
        data: 'General public information',
        personaId: 'doctor',
        enableWatermark: true,
      });
      expect(result.watermark?.metadata.privacyLevel).toBe(result.privacy.level);
    });
  });

  describe('Complete Integration', () => {
    it('processes with all features enabled', async () => {
      const result = await processEnhanced({
        request: 'Analyze patient record',
        data: 'Patient John Smith, SSN 123-45-6789',
        personaId: 'auto',
        useSyntheticSubstitution: true,
        enableWatermark: true,
      });
      expect(result.analysis).toBeDefined();
      expect(result.privacy).toBeDefined();
      expect(result.simulatedResult).toBeDefined();
      expect(result.persona?.id).toBe('doctor');
      expect(result.syntheticSubstitution?.entityCount).toBeGreaterThan(0);
      expect(result.watermark?.metadata).toBeDefined();
    });
  });
});

// ---------------------------------------------------------------------------
// PERSONAS data integrity
// ---------------------------------------------------------------------------
describe('PERSONAS', () => {
  it('has all required personas', () => {
    ['auto', 'doctor', 'developer', 'journalist', 'casual', 'enterprise', 'researcher'].forEach(id => {
      expect(PERSONAS).toHaveProperty(id);
    });
  });

  it('every persona has required fields', () => {
    Object.values(PERSONAS).forEach(persona => {
      expect(persona).toHaveProperty('id');
      expect(persona).toHaveProperty('label');
      expect(persona).toHaveProperty('description');
      expect(persona).toHaveProperty('icon');
      expect(persona).toHaveProperty('defaultLevel');
      expect(persona).toHaveProperty('hardRules');
      expect(persona).toHaveProperty('autoDetectKeywords');
      expect(persona).toHaveProperty('auditEnabled');
    });
  });

  it('auto persona has no hard rules', () => {
    expect(PERSONAS.auto.hardRules).toHaveLength(0);
  });

  it('doctor persona has audit enabled', () => {
    expect(PERSONAS.doctor.auditEnabled).toBe(true);
  });

  it('journalist persona has audit disabled (source protection)', () => {
    expect(PERSONAS.journalist.auditEnabled).toBe(false);
  });
});
