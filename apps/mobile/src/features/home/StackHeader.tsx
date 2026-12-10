import { Stack } from 'expo-router';
import { useTheme } from '@/theme';

/** Themed native header for the root-stack screens (About, service detail); the tab screens use the app header instead. */
export function StackHeader({ title }: { title: string }) {
  const { c, f } = useTheme();
  return (
    <Stack.Screen
      options={{
        headerShown: true,
        title,
        headerStyle: { backgroundColor: c.bg },
        headerTintColor: c.fg,
        headerTitleStyle: { fontFamily: f.heading },
        headerShadowVisible: false,
      }}
    />
  );
}
