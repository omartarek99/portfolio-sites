/** Light feedback for chips, approvals and sends. No-ops on web/unsupported hardware and never throws. */
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const run = (f: () => Promise<void>) => {
  if (Platform.OS !== 'web') void Promise.resolve().then(f).catch(() => {});
};

export const haptics = {
  tap: () => run(() => Haptics.selectionAsync()),
  success: () => run(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
