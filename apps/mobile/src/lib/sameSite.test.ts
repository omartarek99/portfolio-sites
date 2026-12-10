import { sameSite } from './links';

describe('sameSite (in-app viewer stays on the showcase site)', () => {
  const home = 'https://partscout-blond.vercel.app/#build';
  it('keeps same-host https pages in the app', () => {
    expect(sameSite('https://partscout-blond.vercel.app/parts?id=1', home)).toBe(true);
  });
  it('hands everything else to the OS', () => {
    for (const u of [
      'http://partscout-blond.vercel.app/', // downgrade
      'https://evil.vercel.app/',
      'https://partscout-blond.vercel.app.evil.com/',
      'https://user@evil.com/@partscout-blond.vercel.app',
      'mailto:a@b.c',
      'tel:+97400000000',
      'javascript:alert(1)',
      'not a url',
    ])
      expect(sameSite(u, home)).toBe(false);
  });
});
