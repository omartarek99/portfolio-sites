import { describe, expect, it } from 'vitest';
import { navKeyFor } from './routeTitle';

describe('navKeyFor', () => {
  it('names each screen by its navigation label', () => {
    expect(navKeyFor('/week')).toBe('week');
    expect(navKeyFor('/dump')).toBe('dump');
    expect(navKeyFor('/memories')).toBe('memories');
    expect(navKeyFor('/settings')).toBe('settings');
    expect(navKeyFor('/board')).toBe('board');
  });

  it('treats a day or a person under a screen as that screen', () => {
    expect(navKeyFor('/receipt/2026-11-28')).toBe('receipt');
    expect(navKeyFor('/board/abc123')).toBe('board');
  });

  it('tells the archive apart from a single receipt', () => {
    expect(navKeyFor('/receipts')).toBe('archive');
    expect(navKeyFor('/receipt')).toBe('receipt');
  });

  it('leaves the home screen (and anything unknown) without a key', () => {
    expect(navKeyFor('/')).toBeNull();
    expect(navKeyFor('/nope')).toBeNull();
    expect(navKeyFor('/weekend')).toBeNull();
  });
});
