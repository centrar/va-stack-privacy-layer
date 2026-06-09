/**
 * Privacy-respecting analytics utilities
 * 
 * Tracks anonymous usage metrics without collecting PII.
 * All data stays local unless explicitly configured.
 */

interface AnalyticsEvent {
  event: string;
  properties?: Record<string, any>;
  timestamp: number;
}

class AnalyticsManager {
  private events: AnalyticsEvent[] = [];
  private enabled: boolean = false;

  constructor() {
    // Defer env check to first use — process.env may not be populated at module
    // load time in Next.js static export builds.
  }

  private get isEnabled(): boolean {
    if (!this.enabled) {
      this.enabled = process.env.NEXT_PUBLIC_ENABLE_ANALYTICS === 'true';
    }
    return this.enabled;
  }

  /**
   * Track an event
   * 
   * @param event - Event name
   * @param properties - Optional event properties (no PII!)
   */
  track(event: string, properties?: Record<string, any>) {
    if (!this.isEnabled) return;

    const analyticsEvent: AnalyticsEvent = {
      event,
      properties: this.sanitizeProperties(properties),
      timestamp: Date.now(),
    };

    this.events.push(analyticsEvent);

    // Keep only last 100 events to prevent memory leaks
    if (this.events.length > 100) {
      this.events.shift();
    }

    // Log to console in development
    if (process.env.NODE_ENV === 'development') {
      console.log('[Analytics]', analyticsEvent);
    }
  }

  /**
   * Sanitize properties to remove any potential PII
   */
  private sanitizeProperties(properties?: Record<string, any>): Record<string, any> {
    if (!properties) return {};

    const sanitized: Record<string, any> = {};

    for (const [key, value] of Object.entries(properties)) {
      // Skip keys that might contain PII
      if (this.isPIIKey(key)) continue;

      // Only include primitive values
      if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
        sanitized[key] = value;
      }
    }

    return sanitized;
  }

  /**
   * Check if a key might contain PII
   */
  private isPIIKey(key: string): boolean {
    const piiKeywords = [
      'email', 'name', 'phone', 'address', 'ssn', 'password',
      'token', 'key', 'secret', 'credential', 'user', 'id'
    ];

    return piiKeywords.some(keyword => key.toLowerCase().includes(keyword));
  }

  /**
   * Get analytics summary (for debugging)
   */
  getSummary() {
    const eventCounts: Record<string, number> = {};

    for (const event of this.events) {
      eventCounts[event.event] = (eventCounts[event.event] || 0) + 1;
    }

    return {
      totalEvents: this.events.length,
      eventCounts,
      enabled: this.isEnabled,
    };
  }

  /**
   * Clear all events
   */
  clear() {
    this.events = [];
  }
}

// Singleton instance
export const analytics = new AnalyticsManager();

// Convenience functions
export const trackEvent = (event: string, properties?: Record<string, any>) => {
  analytics.track(event, properties);
};

export const trackPrivacySelection = (level: string, method: string) => {
  analytics.track('privacy_selection', { level, method });
};

export const trackPersonaDetection = (persona: string, confidence: number) => {
  analytics.track('persona_detection', { persona, confidence });
};

export const trackSyntheticSubstitution = (entityCount: number) => {
  analytics.track('synthetic_substitution', { entityCount });
};
