import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { bootNetwork } from '@/lib/network';
import { bootOutbox } from '@/lib/outbox';
import { persistOptions, queryClient } from '@/lib/queryClient';
import { ThemeProvider } from '@/theme';
import { ToastHost } from '@/ui';

/** Root providers. i18n must already be booted (see app/_layout.tsx) — ThemeProvider reads the active language. */
export function AppProviders({ children }: { children: ReactNode }) {
  useEffect(() => {
    const stopNetwork = bootNetwork(); // connectivity + app-focus → React Query
    const stopOutbox = bootOutbox(); // flush queued writes now / on reconnect / on foreground
    return () => {
      stopOutbox();
      stopNetwork();
    };
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <ThemeProvider>
          <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
            {children}
            <ToastHost />
          </PersistQueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });
