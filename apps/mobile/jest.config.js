/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // workspace package ships TypeScript source; map straight to it so Babel transforms it
    '^@vizo/shared$': '<rootDir>/../../packages/shared/src/index.ts',
  },
  // pnpm nests packages under node_modules/.pnpm/<pkg>/node_modules/<name>; still transform the RN/Expo ones.
  transformIgnorePatterns: [
    'node_modules/(?!(\\.pnpm/[^/]+/node_modules/)?((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@shopify/flash-list|react-native-svg))',
  ],
  testPathIgnorePatterns: ['/node_modules/', '/dist', '/dist-android'],
};
