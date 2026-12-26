import { Almarai_400Regular } from '@expo-google-fonts/almarai/400Regular';
import { Almarai_700Bold } from '@expo-google-fonts/almarai/700Bold';
import { Almarai_800ExtraBold } from '@expo-google-fonts/almarai/800ExtraBold';
import { Anton_400Regular } from '@expo-google-fonts/anton/400Regular';
import { NotoSansArabic_400Regular } from '@expo-google-fonts/noto-sans-arabic/400Regular';
import { NotoSansArabic_500Medium } from '@expo-google-fonts/noto-sans-arabic/500Medium';
import { NotoSansArabic_600SemiBold } from '@expo-google-fonts/noto-sans-arabic/600SemiBold';
import { Poppins_400Regular } from '@expo-google-fonts/poppins/400Regular';
import { Poppins_500Medium } from '@expo-google-fonts/poppins/500Medium';
import { Poppins_600SemiBold } from '@expo-google-fonts/poppins/600SemiBold';
import { Poppins_700Bold } from '@expo-google-fonts/poppins/700Bold';
import { Poppins_800ExtraBold } from '@expo-google-fonts/poppins/800ExtraBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { ElMessiri_700Bold } from '@expo-google-fonts/el-messiri/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { bootI18n, reloadApp } from '@/i18n';
import { kv } from '@/lib/storage';
import { usePrefs } from '@/lib/prefs';
import { useSession } from '@/lib/session';
import { AppProviders } from '@/providers/AppProviders';
import { usePushBoot } from '@/features/projects/usePush';
// Register outbox handlers at boot so jobs restored from disk are flushed without waiting for a screen to load.
import '@/features/tasks/requests';
import '@/lib/realtime'; // also registers 'chat.send'
import { useTheme } from '@/theme';

void SplashScreen.preventAutoHideAsync().catch(() => {});

// Keys must equal the family names in @vizo/shared `fonts` (the theme refers to them by name).
// Only the weights we use are imported, so the bundle doesn't ship every Poppins/Noto variant.
const FONTS = {
  Anton_400Regular,
  Poppins_400Regular,
  Poppins_500Medium,
  Poppins_600SemiBold,
  Poppins_700Bold,
  Poppins_800ExtraBold,
  Almarai_400Regular,
  Almarai_700Bold,
  Almarai_800ExtraBold,
  NotoSansArabic_400Regular,
  NotoSansArabic_500Medium,
  NotoSansArabic_600SemiBold,
  // The category names in Recent work (WorkShowcase).
  BricolageGrotesque_700Bold,
  ElMessiri_700Bold,
};

const RELOAD_KEY = 'vizo.rtl.reloaded';

/**
 * Flipping layout direction needs a JS reload. Guard against a reload loop (e.g. a host that ignores forceRTL):
 * at most one reload per 15 s — after that we carry on with whatever direction we have.
 */
async function reloadOnce(): Promise<boolean> {
  try {
    if (Date.now() - Number(await kv.getItem(RELOAD_KEY)) < 15_000) return false;
    await kv.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    return false;
  }
  await reloadApp();
  return true;
}

/** A deep link or notification opens its screen on top of the tabs, so back goes somewhere instead of closing the app. */
export const unstable_settings = { initialRouteName: '(tabs)' };

function RootStack() {
  const { c, name } = useTheme();
  usePushBoot(); // cold-start notification taps + device registration, whatever tab is open
  return (
    <>
      <StatusBar style={name === 'dark' ? 'light' : 'dark'} />
      {/* The ONLY full-screen background: everything stacked above it stays transparent (each extra opaque layer was a full
          1080x2400 fill per frame - measured 4-5x overdraw and ~11 ms GPU per scroll frame). */}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        <Stack.Screen name="project/[id]/task/[taskId]" options={{ presentation: 'transparentModal', animation: 'fade', contentStyle: { backgroundColor: 'transparent' } }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts(FONTS);
  const prefsReady = usePrefs((s) => s.hydrated);
  const sessionReady = useSession((s) => s.hydrated);
  const [i18nReady, setI18nReady] = useState(false);

  // Language lives in persisted prefs, so i18n can only boot once they've hydrated (and before anything renders).
  useEffect(() => {
    if (!prefsReady || i18nReady) return;
    const { needsReload } = bootI18n();
    if (needsReload) void reloadOnce().then((reloading) => !reloading && setI18nReady(true));
    else setI18nReady(true);
  }, [prefsReady, i18nReady]);

  // A font error must not brick the app: fall back to system fonts.
  const ready = (fontsLoaded || !!fontError) && prefsReady && sessionReady && i18nReady;

  useEffect(() => {
    if (ready) void SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null; // native splash is still up

  return (
    <AppProviders>
      <RootStack />
    </AppProviders>
  );
}
