import { useCallback, useEffect } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect, usePathname, useRootNavigationState, useRouter } from 'expo-router';
import { bootPush, clearProjectNotifications } from '@/lib/push';

let here = '';

/**
 * Wires push into the router: foreground rules, tap → deep link, token refresh. Mount it once the app is running —
 * ideally at the root, and the Projects layout also calls it (idempotent, ref-counted) so it works either way.
 */
export function usePushBoot(): void {
  const router = useRouter();
  const pathname = usePathname();
  const ready = !!useRootNavigationState()?.key; // navigating before the root navigator mounts throws
  useEffect(() => {
    here = pathname;
  }, [pathname]);
  useEffect(() => (ready ? bootPush({ go: (href) => router.navigate(href), where: () => here }) : undefined), [ready, router]);
}

/** While the Projects tab is in front (and whenever the app returns to it), remove that project's notifications from the shade. */
export function useClearNotifications(projectId: string): void {
  useFocusEffect(
    useCallback(() => {
      void clearProjectNotifications(projectId);
      const sub = AppState.addEventListener('change', (s) => s === 'active' && void clearProjectNotifications(projectId));
      return () => sub.remove();
    }, [projectId]),
  );
}
