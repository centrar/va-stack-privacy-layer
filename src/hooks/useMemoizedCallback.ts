import { useCallback, useRef } from 'react';

/**
 * Custom hook for memoizing expensive callback results
 * 
 * Caches the result of a callback based on input parameters.
 * Useful for expensive computations that don't need to run on every render.
 * 
 * @param callback - The callback function to memoize
 * @param dependencies - Dependencies array (like useCallback)
 * @returns Memoized callback function
 * 
 * @example
 * ```typescript
 * const expensiveAnalysis = useMemoizedCallback(
 *   (text: string) => analyzeSensitivity(text),
 *   []
 * );
 * ```
 */
export function useMemoizedCallback<T extends (...args: any[]) => any>(
  callback: T,
  dependencies: React.DependencyList
): T {
  const cache = useRef<Map<string, ReturnType<T>>>(new Map());

  return useCallback(
    ((...args: Parameters<T>) => {
      const key = JSON.stringify(args);

      if (cache.current.has(key)) {
        // Safe: we only set values via callback(...args) which returns ReturnType<T>
        return cache.current.get(key) as ReturnType<T>;
      }

      const result = callback(...args) as ReturnType<T>;
      cache.current.set(key, result);

      // Limit cache size to prevent memory leaks
      if (cache.current.size > 100) {
        const firstKey = cache.current.keys().next().value;
        if (firstKey !== undefined) {
          cache.current.delete(firstKey);
        }
      }

      return result;
    }) as T,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    dependencies
  );
}
