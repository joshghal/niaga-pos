import type { Config } from 'jest';
import nextJest from 'next/jest';

const createJestConfig = nextJest({ dir: './' });

const esmPackages = [
  'msw',
  '@mswjs',
  'until-async',
  '@bundled-es-modules',
].join('|');

const config: Config = {
  testEnvironment: 'jsdom',
  testEnvironmentOptions: {
    customExportConditions: [''],
  },
  setupFiles: ['<rootDir>/src/test/jest.polyfills.ts'],
  setupFilesAfterEnv: ['<rootDir>/src/test/setup.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@kompres/shared$': '<rootDir>/../../packages/shared/src',
  },
  testMatch: ['**/__tests__/**/*.test.ts(x)?'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/components/ui/**',
    '!src/test/**',
  ],
};

// next/jest returns an async function that resolves the config.
// We need to intercept and fix transformIgnorePatterns to allow ESM packages.
const baseConfigFn = createJestConfig(config);

export default async function jestConfig() {
  const resolved = await (baseConfigFn as () => Promise<Config>)();
  // Patch transformIgnorePatterns to allow ESM packages through
  resolved.transformIgnorePatterns = [
    `/node_modules/(?!.pnpm)(?!(@kompres/shared|${esmPackages})/)`,
    `/node_modules/.pnpm/(?!(@kompres\\+shared|${esmPackages.replace(/\//g, '\\+')})@)`,
    '^.+\\.module\\.(css|sass|scss)$',
  ];
  return resolved;
}
