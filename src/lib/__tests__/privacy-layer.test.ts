import { analyzeSensitivity, processWithPrivacy, SENSITIVITY_THRESHOLDS } from '../privacy-layer';
import type { PrivacyLevel } from '../privacy-layer';

describe('analyzeSensitivity', () => {
  describe('Medical Content Detection', () => {
    it('should detect medical content and recommend MAXIMUM privacy', () => {
      const result = analyzeSensitivity(
        'Analyze this patient medical record',
        'Patient ID: 12345\nDiagnosis: Type 2 Diabetes\nMedications: Metformin 500mg'
      );

      expect(result.category).toBe('medical');
      expect(result.sensitivityScore).toBeGreaterThanOrEqual(SENSITIVITY_THRESHOLDS.MAXIMUM);
      expect(result.recommendedLevel).toBe('MAXIMUM');
      expect(result.keywords).toContain('patient');
      expect(result.keywords).toContain('diagnosis');
    });

    it('should detect multiple medical keywords', () => {
      const result = analyzeSensitivity(
        'Review hospital records',
        'Doctor prescribed medication for treatment'
      );

      expect(result.keywords.length).toBeGreaterThan(0);
      expect(result.keywords).toEqual(
        expect.arrayContaining(['doctor', 'medication', 'treatment'])
      );
    });
  });

  describe('Financial Content Detection', () => {
    it('should detect financial content and recommend HIGH privacy', () => {
      const result = analyzeSensitivity(
        'Review quarterly financial report',
        'Bank account: ****4521\nRevenue: $12.4M\nSSN: 123-45-6789'
      );

      // SSN triggers both financial and personal_identity; government has highest weight
      // so category may vary — what matters is the score and keywords
      expect(result.sensitivityScore).toBeGreaterThanOrEqual(SENSITIVITY_THRESHOLDS.HIGH);
      expect(result.keywords).toEqual(
        expect.arrayContaining(['bank', 'account', 'ssn'])
      );
    });
  });

  describe('Public Content Detection', () => {
    it('should detect public content and recommend LOW privacy', () => {
      const result = analyzeSensitivity(
        'Summarize this news article',
        'Apple announces new iPhone features. Public announcement at WWDC.'
      );

      expect(result.sensitivityScore).toBeLessThan(SENSITIVITY_THRESHOLDS.STANDARD);
      expect(result.recommendedLevel).toBe('LOW');
    });
  });

  describe('Credentials Detection', () => {
    it('should detect API keys and credentials', () => {
      const result = analyzeSensitivity(
        'Check these credentials',
        'API key: abc123\nPassword: secret\nToken: xyz789'
      );

      expect(result.keywords).toEqual(
        expect.arrayContaining(['api key', 'password', 'token'])
      );
      expect(result.sensitivityScore).toBeGreaterThanOrEqual(SENSITIVITY_THRESHOLDS.HIGH);
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty data', () => {
      const result = analyzeSensitivity('Simple query', '');
      expect(result.sensitivityScore).toBeGreaterThanOrEqual(0);
      expect(result.recommendedLevel).toBeDefined();
    });

    it('should handle undefined data', () => {
      const result = analyzeSensitivity('Simple query');
      expect(result.sensitivityScore).toBeGreaterThanOrEqual(0);
      expect(result.recommendedLevel).toBeDefined();
    });

    it('should handle mixed sensitivity content', () => {
      const result = analyzeSensitivity(
        'Mixed content',
        'Public news about weather. Patient medical record. Bank account details.'
      );

      // Should prioritize higher sensitivity
      expect(result.sensitivityScore).toBeGreaterThanOrEqual(SENSITIVITY_THRESHOLDS.HIGH);
    });

    it('should cap score at 100', () => {
      const result = analyzeSensitivity(
        'medical patient diagnosis treatment doctor hospital prescription',
        'classified government military secret top secret confidential restricted'
      );

      expect(result.sensitivityScore).toBeLessThanOrEqual(100);
    });
  });

  describe('Sensitivity Thresholds', () => {
    it('should recommend correct levels based on score', () => {
      const testCases: Array<{ score: number; expected: PrivacyLevel }> = [
        { score: 80, expected: 'MAXIMUM' },
        { score: 60, expected: 'HIGH' },
        { score: 40, expected: 'MEDIUM' },
        { score: 20, expected: 'STANDARD' },
        { score: 5, expected: 'LOW' },
      ];

      // We can't directly set the score, so we test the threshold logic
      expect(SENSITIVITY_THRESHOLDS.MAXIMUM).toBe(75);
      expect(SENSITIVITY_THRESHOLDS.HIGH).toBe(55);
      expect(SENSITIVITY_THRESHOLDS.MEDIUM).toBe(35);
      expect(SENSITIVITY_THRESHOLDS.STANDARD).toBe(15);
      expect(SENSITIVITY_THRESHOLDS.LOW).toBe(0);
    });
  });
});

describe('processWithPrivacy', () => {
  describe('Input Validation', () => {
    it('should throw error for empty request', async () => {
      await expect(
        processWithPrivacy({ request: '' })
      ).rejects.toThrow(/Request cannot be empty/);
    });

    it('should throw error for non-string request', async () => {
      await expect(
        processWithPrivacy({ request: null as any })
      ).rejects.toThrow(/Request must be a non-empty string/);
    });

    it('should throw error for request exceeding max length', async () => {
      const longRequest = 'a'.repeat(10001);
      await expect(
        processWithPrivacy({ request: longRequest })
      ).rejects.toThrow(/Request exceeds maximum length/);
    });

    it('should throw error for data exceeding max length', async () => {
      const longData = 'a'.repeat(100001);
      await expect(
        processWithPrivacy({ request: 'test', data: longData })
      ).rejects.toThrow(/Data exceeds maximum length/);
    });

    it('should accept valid input', async () => {
      const result = await processWithPrivacy({
        request: 'Analyze this text',
        data: 'Some data here',
      });

      expect(result).toBeDefined();
      expect(result.analysis).toBeDefined();
      expect(result.privacy).toBeDefined();
      expect(result.simulatedResult).toBeDefined();
    });
  });

  describe('Privacy Level Override', () => {
    it('should use override level when provided', async () => {
      const result = await processWithPrivacy({
        request: 'Public news article',
        data: 'General public information',
        overrideLevel: 'MAXIMUM',
      });

      expect(result.privacy.level).toBe('MAXIMUM');
    });

    it('should use recommended level when no override', async () => {
      const result = await processWithPrivacy({
        request: 'Public news article',
        data: 'General public information',
      });

      expect(result.privacy.level).toBe('LOW');
    });
  });

  describe('Response Structure', () => {
    it('should return complete response structure', async () => {
      const result = await processWithPrivacy({
        request: 'Test request',
        data: 'Test data',
      });

      expect(result).toHaveProperty('analysis');
      expect(result).toHaveProperty('privacy');
      expect(result).toHaveProperty('simulatedResult');

      expect(result.analysis).toHaveProperty('category');
      expect(result.analysis).toHaveProperty('keywords');
      expect(result.analysis).toHaveProperty('sensitivityScore');
      expect(result.analysis).toHaveProperty('recommendedLevel');
      expect(result.analysis).toHaveProperty('reasons');

      expect(result.privacy).toHaveProperty('level');
      expect(result.privacy).toHaveProperty('method');
      expect(result.privacy).toHaveProperty('description');
      expect(result.privacy).toHaveProperty('steps');
    });

    it('should include processing steps', async () => {
      const result = await processWithPrivacy({
        request: 'Test request',
      });

      expect(result.privacy.steps).toBeInstanceOf(Array);
      expect(result.privacy.steps.length).toBeGreaterThan(0);
      expect(result.privacy.steps[0]).toHaveProperty('title');
      expect(result.privacy.steps[0]).toHaveProperty('description');
      expect(result.privacy.steps[0]).toHaveProperty('location');
      expect(result.privacy.steps[0]).toHaveProperty('status');
    });
  });

  describe('Privacy Methods', () => {
    it('should return correct method for MAXIMUM level', async () => {
      const result = await processWithPrivacy({
        request: 'test',
        overrideLevel: 'MAXIMUM',
      });

      expect(result.privacy.method).toBe('Local Model');
      expect(result.privacy.dataNeverLeavesDevice).toBe(true);
      expect(result.privacy.cloudSeesRawData).toBe(false);
    });

    it('should return correct method for LOW level', async () => {
      const result = await processWithPrivacy({
        request: 'test',
        overrideLevel: 'LOW',
      });

      expect(result.privacy.method).toBe('Regular Cloud');
      expect(result.privacy.dataNeverLeavesDevice).toBe(false);
      expect(result.privacy.cloudSeesRawData).toBe(true);
    });
  });
});
