import { useState, useCallback, useRef } from 'react';

interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

interface RateLimitResult {
  isAllowed: boolean;
  remainingRequests: number;
  resetTime: number;
}

/**
 * Custom hook for client-side rate limiting
 * 
 * Tracks requests in a sliding window and enforces rate limits.
 * Useful for preventing abuse and managing API quotas.
 * 
 * @param config - Rate limit configuration
 * @returns Function to check if request is allowed and current status
 * 
 * @example
 * ```typescript
 * const { checkRateLimit, reset } = useRateLimit({
 *   maxRequests: 10,
 *   windowMs: 60000 // 10 requests per minute
 * });
 * 
 * const handleSubmit = () => {
 *   const { isAllowed, remainingRequests } = checkRateLimit();
 *   if (!isAllowed) {
 *     alert('Rate limit exceeded. Please wait.');
 *     return;
 *   }
 *   // Process request...
 * };
 * ```
 */
export function useRateLimit(config: RateLimitConfig) {
  const { maxRequests, windowMs } = config;
  const requestTimestamps = useRef<number[]>([]);
  const [remainingRequests, setRemainingRequests] = useState(maxRequests);

  const checkRateLimit = useCallback((): RateLimitResult => {
    const now = Date.now();
    const windowStart = now - windowMs;

    // Remove timestamps outside the current window
    requestTimestamps.current = requestTimestamps.current.filter(
      timestamp => timestamp > windowStart
    );

    const currentCount = requestTimestamps.current.length;
    const isAllowed = currentCount < maxRequests;

    if (isAllowed) {
      requestTimestamps.current.push(now);
    }

    const remaining = Math.max(0, maxRequests - requestTimestamps.current.length);
    setRemainingRequests(remaining);

    // Calculate reset time (when oldest request expires)
    const oldestTimestamp = requestTimestamps.current[0];
    const resetTime = oldestTimestamp ? oldestTimestamp + windowMs : now + windowMs;

    return {
      isAllowed,
      remainingRequests: remaining,
      resetTime,
    };
  }, [maxRequests, windowMs]);

  const reset = useCallback(() => {
    requestTimestamps.current = [];
    setRemainingRequests(maxRequests);
  }, [maxRequests]);

  const getStatus = useCallback(() => {
    const now = Date.now();
    const windowStart = now - windowMs;

    // Clean up old timestamps
    requestTimestamps.current = requestTimestamps.current.filter(
      timestamp => timestamp > windowStart
    );

    const remaining = Math.max(0, maxRequests - requestTimestamps.current.length);
    const oldestTimestamp = requestTimestamps.current[0];
    const resetTime = oldestTimestamp ? oldestTimestamp + windowMs : now + windowMs;

    return {
      remainingRequests: remaining,
      resetTime,
      isLimited: remaining === 0,
    };
  }, [maxRequests, windowMs]);

  return {
    checkRateLimit,
    reset,
    getStatus,
    remainingRequests,
  };
}
