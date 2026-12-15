import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'.', testMatch:'members.large.ts', workers:1, timeout:900_000,
  outputDir:'../../../.cache/member-simulation', reporter:'list',
});
