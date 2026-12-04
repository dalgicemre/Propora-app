/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  // Runs Reanimated and Worklets on their JS implementation in tests (react-native-reanimated/jest).
  resolver: 'react-native-reanimated/jest/resolver',
  testMatch: ['**/?(*.)test.[jt]s?(x)'],
  setupFilesAfterEnv: ['<rootDir>/jest.setup.ts'],
  testPathIgnorePatterns: ['/node_modules/', '/.maestro/', '/supabase/'],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/*.d.ts', '!src/app/**', '!src/**/index.ts', '!src/**/__tests__/**'],
  coverageThreshold: {
    './src/lib/finance/': { branches: 85, functions: 95, lines: 95, statements: 95 },
  },
};
