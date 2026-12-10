import { typingEmitter } from './realtime';

jest.mock('./api', () => ({ getApi: jest.fn(), isDemo: true, useApi: jest.fn() }));

describe('typingEmitter', () => {
  it('sends "on" at most every 3 s per thread, "off" once and only after an "on"', () => {
    let now = 0;
    const sent: string[] = [];
    const emit = typingEmitter((p) => sent.push(`${p.threadKey}:${p.on ? 'on' : 'off'}`), () => now);

    emit('general', false); // never typed → nothing to clear
    emit('general', true);
    now = 1000;
    emit('general', true); // throttled
    emit('task:t1', true); // other thread: its own budget
    now = 3000;
    emit('general', true);
    emit('general', false);
    emit('general', false); // already off
    now = 3100;
    emit('general', true); // a new burst starts right away

    expect(sent).toEqual(['general:on', 'task:t1:on', 'general:on', 'general:off', 'general:on']);
  });
});
