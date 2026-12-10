const { getDefaultConfig } = require('expo/metro-config');

// Expo's default config already watches the pnpm workspace root, follows symlinks and resolves workspace
// packages (@vizo/shared: TypeScript source + its i18n JSON). Keep it default — overriding watchFolders breaks that.
module.exports = getDefaultConfig(__dirname);
