import { onlineManager } from '@tanstack/react-query';
import { bootNetwork } from './network';
import { bootOutbox, flush, outbox, useOutboxStore } from './outbox';

type Emit = (s: { isConnected?: boolean; isInternetReachable?: boolean }) => void;
jest.mock('expo-network', () => {
  let listener: Emit = () => {};
  return {
    addNetworkStateListener: (l: Emit) => ((listener = l), { remove: jest.fn() }),
    getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }),
    __emit: (s: Parameters<Emit>[0]) => listener(s),
  };
});
const emit = (jest.requireMock('expo-network') as { __emit: Emit }).__emit;

describe('connectivity → outbox', () => {
  it('holds writes while offline and flushes them when the connection returns', async () => {
    useOutboxStore.setState({ jobs: [], failed: [] });
    const stopNet = bootNetwork();
    const stopOutbox = bootOutbox();
    const sent: number[] = [];
    outbox.register('n', async (p: number) => void sent.push(p));

    emit({ isConnected: false, isInternetReachable: false });
    expect(onlineManager.isOnline()).toBe(false);
    await outbox.enqueue('n', 1);
    await flush();
    expect(sent).toEqual([]); // queued, not attempted
    expect(useOutboxStore.getState().jobs).toHaveLength(1);

    emit({ isConnected: true, isInternetReachable: undefined }); // unknown reachability counts as online
    await flush();
    expect(sent).toEqual([1]);
    expect(useOutboxStore.getState().jobs).toHaveLength(0);

    stopOutbox();
    stopNet();
  });
});
