import { MAX_COMMAND, MAX_HISTORY, appendEntry, runCommand, type TerminalText } from './terminal';

const text: TerminalText = {
  whoami: 'WHOAMI',
  ls: 'LS',
  cat: 'CAT',
  help: 'HELP',
  contact: 'CONTACT',
  hire: 'HIRE',
  notFound: (c) => `NOT FOUND ${c}`,
};

describe('runCommand', () => {
  it.each([
    ['whoami', 'WHOAMI', undefined],
    ['ls services', 'LS', undefined],
    ['cat work.txt', 'CAT', undefined],
    ['help', 'HELP', undefined],
    ['contact', 'CONTACT', 'contact'],
    ['hire', 'HIRE', 'hire'],
    ['clear', '', 'clear'],
  ])('%s → %j / action %s', (input, out, action) => {
    expect(runCommand(input, text)).toEqual({ cmd: input, out, ...(action ? { action } : {}) });
  });

  it('ignores case, surrounding and repeated spaces but keeps what was typed', () => {
    expect(runCommand('  LS   Services ', text)).toEqual({ cmd: 'LS   Services', out: 'LS' });
    expect(runCommand('Cat WORK.txt', text).out).toBe('CAT');
  });

  it('answers unknown commands with "command not found"', () => {
    expect(runCommand('sudo rm -rf /', text)).toEqual({ cmd: 'sudo rm -rf /', out: 'NOT FOUND sudo rm -rf /' });
    expect(runCommand('whoami now', text).out).toBe('NOT FOUND whoami now');
  });

  it('caps the command at 60 characters', () => {
    expect(runCommand('x'.repeat(200), text).cmd).toHaveLength(MAX_COMMAND);
    expect(MAX_COMMAND).toBe(60);
  });
});

describe('appendEntry', () => {
  it('keeps at most 20 entries, newest last', () => {
    let h: { cmd: string; out: string }[] = [];
    for (let i = 0; i < 25; i++) h = appendEntry(h, { cmd: String(i), out: '' });
    expect(h).toHaveLength(MAX_HISTORY);
    expect(h[0]?.cmd).toBe('5');
    expect(h[19]?.cmd).toBe('24');
  });
});
