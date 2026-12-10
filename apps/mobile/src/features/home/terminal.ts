import type { TerminalEntry } from '@/ui';

/** Commands the Home terminal understands. Pure: the caller resolves the (translated) answers and performs the actions. */
export interface TerminalText {
  whoami: string;
  ls: string;
  cat: string;
  help: string;
  contact: string;
  hire: string;
  notFound: (cmd: string) => string;
}

export type TerminalAction = 'contact' | 'hire' | 'clear';

export interface RunResult {
  /** what the user typed (trimmed, capped) — shown after the prompt */
  cmd: string;
  out: string;
  action?: TerminalAction;
}

export const MAX_COMMAND = 60;
export const MAX_HISTORY = 20;

/** The chips shown under the terminal, in order: the three showcase answers, then the three navigation commands. */
export const SHOWCASE = ['whoami', 'ls services', 'cat work.txt'] as const;
export const NAVIGATE = ['help', 'contact', 'hire'] as const;

export function runCommand(input: string, text: TerminalText): RunResult {
  const cmd = input.trim().slice(0, MAX_COMMAND);
  const key = cmd.toLowerCase().replace(/\s+/g, ' ');
  switch (key) {
    case 'whoami':
      return { cmd, out: text.whoami };
    case 'ls':
    case 'ls services':
    case 'ls services/':
      return { cmd, out: text.ls };
    case 'cat work.txt':
      return { cmd, out: text.cat };
    case 'help':
      return { cmd, out: text.help };
    case 'contact':
      return { cmd, out: text.contact, action: 'contact' };
    case 'hire':
      return { cmd, out: text.hire, action: 'hire' };
    case 'clear':
      return { cmd, out: '', action: 'clear' };
    default:
      return { cmd, out: text.notFound(cmd) };
  }
}

/** Newest last; the oldest entries fall off past MAX_HISTORY. */
export const appendEntry = (history: readonly TerminalEntry[], entry: TerminalEntry): TerminalEntry[] =>
  [...history, entry].slice(-MAX_HISTORY);
