import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'.', testMatch:'health.large.ts', workers:1, timeout:900_000,
  outputDir:'../../../.cache/health-simulation', reporter:'list',
});
