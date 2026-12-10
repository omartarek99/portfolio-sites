import { Linking } from 'react-native';
import { redirectSystemPath } from '../../app/+native-intent';
import { isSafeUrl, openExternal, openWhatsApp } from './links';

const open = jest.spyOn(Linking, 'openURL');
beforeEach(() => open.mockReset().mockResolvedValue(undefined));

describe('openExternal allow-list', () => {
  it.each([
    'https://vizo.qa/p/AB12CD',
    'https://wa.me/97477418054?text=Hi%20Vizo',
    'mailto:omartarekesmat@gmail.com?subject=Hi',
    'tel:+97477418054',
  ])('opens %s', async (url) => {
    expect(await openExternal(url)).toBe(true);
    expect(open).toHaveBeenCalledWith(url);
  });

  it.each([
    'http://vizo.qa', // cleartext
    'javascript:alert(1)',
    'intent://scan/#Intent;scheme=zxing;end',
    'file:///data/data/qa.vizo.app/databases',
    'content://media/external/images',
    'sms:+97477418054',
    'whatsapp://send?text=hi',
    'https://good.example@evil.example/', // credentials in the authority
    'https://',
    'https://vizo.qa/\nhttp://evil',
    ' https://vizo.qa',
    'tel:abc',
    '',
  ])('refuses %j without calling the OS', async (url) => {
    expect(isSafeUrl(url)).toBe(false);
    expect(await openExternal(url)).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it('reports false (never throws) when the OS has no handler', async () => {
    open.mockRejectedValueOnce(new Error('no activity'));
    expect(await openExternal('https://vizo.qa')).toBe(false);
  });
});

describe('openWhatsApp', () => {
  it('opens wa.me with the greeting', async () => {
    expect(await openWhatsApp()).toBe(true);
    expect(open.mock.calls[0]?.[0]).toMatch(/^https:\/\/wa\.me\/97477418054\?text=Hi%20Vizo/);
  });

  it('falls back to email when WhatsApp cannot be opened', async () => {
    open.mockRejectedValueOnce(new Error('no handler'));
    expect(await openWhatsApp('hello')).toBe(true);
    expect(open).toHaveBeenLastCalledWith(expect.stringMatching(/^mailto:/));
  });
});

describe('redirectSystemPath (App Links)', () => {
  const r = (path: string) => redirectSystemPath({ path, initial: true });
  it('strips host and the /ar mirror', () => {
    expect(r('https://vizo.qa/ar/p/AB12CD')).toBe('/p/AB12CD');
    expect(r('https://vizo.qa/p/AB12CD?x=1')).toBe('/p/AB12CD?x=1');
    expect(r('https://vizo.qa/ar/brief')).toBe('/brief');
    expect(r('https://vizo.qa/ar')).toBe('/');
    expect(r('https://vizo.qa/')).toBe('/');
    expect(r('https://vizo.qa/arabic')).toBe('/arabic'); // only the exact /ar segment is stripped
  });
  it('passes custom-scheme links through', () => {
    expect(r('vizo://p/AB12CD')).toBe('vizo://p/AB12CD');
  });
});
