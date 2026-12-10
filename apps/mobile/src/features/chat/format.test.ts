import { linksOf, mentionRoles, parseFormat, plainText } from './format';

const kinds = (s: string) => parseFormat(s).map((x) => [x.t, x.v]);

describe('parseFormat', () => {
  it('formats *bold*, _italic_ and `code`, dropping the marks', () => {
    expect(kinds('a *b* c _d_ `e`')).toEqual([
      ['text', 'a '], ['bold', 'b'], ['text', ' c '], ['italic', 'd'], ['text', ' '], ['code', 'e'],
    ]);
    expect(plainText('a *b* c _d_ `e`')).toBe('a b c d e');
  });

  it('leaves look-alikes alone: 2*3*4, snake_case, hugging spaces, unclosed marks', () => {
    for (const s of ['2*3*4', 'a_b_c', '* not bold *', 'half *open', 'snake_case_name']) expect(kinds(s)).toEqual([['text', s]]);
  });

  it('code wins over the marks inside it', () => {
    expect(kinds('`*a* _b_`')).toEqual([['code', '*a* _b_']]);
  });

  it('works next to Arabic letters (no ASCII word boundary involved)', () => {
    expect(kinds('مرحبا *عمر* شكرا')).toEqual([['text', 'مرحبا '], ['bold', 'عمر'], ['text', ' شكرا']]);
  });

  it('links https only, without the sentence punctuation, and refuses credentials in the authority', () => {
    expect(parseFormat('see https://vizo.qa/p/AB12CD.')).toEqual([
      { t: 'text', v: 'see ' },
      { t: 'link', v: 'https://vizo.qa/p/AB12CD', href: 'https://vizo.qa/p/AB12CD' },
      { t: 'text', v: '.' },
    ]);
    expect(linksOf('(https://vizo.qa) https://vizo.qa')).toEqual(['https://vizo.qa']);
    expect(linksOf('http://vizo.qa https://good.example@evil.example/')).toEqual([]);
  });

  it('mentions: @omar / @Omar / @عمر / @client, never inside an email', () => {
    expect(mentionRoles('hi @Omar and @client, @عمر!')).toEqual(['omar', 'client']);
    expect(mentionRoles('mail a@omar.com or @omarx')).toEqual([]);
    expect(parseFormat('@عمر شكرا')[0]).toEqual({ t: 'mention', v: '@عمر', role: 'omar' });
  });
});
