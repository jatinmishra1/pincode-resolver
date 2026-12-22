import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Cache } from '../src/lib/cache.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('returns a saved value until it expires', () => {
  const cache = new Cache(1000);
  cache.set('110001', 'offices');
  vi.advanceTimersByTime(999);
  expect(cache.get('110001')).toBe('offices');
  vi.advanceTimersByTime(1);
  expect(cache.get('110001')).toBeUndefined();
});

it('returns undefined for an unknown key', () => {
  expect(new Cache(1000).get('110001')).toBeUndefined();
});
