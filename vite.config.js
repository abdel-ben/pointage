import { defineConfig, configDefaults } from 'vitest/config';
import react from '@vitejs/plugin-react';

// base './': the site is served under https://abdel-ben.github.io/pointage/
export default defineConfig({
  base: './',
  plugins: [react()],
  // .claude/ may hold git worktrees of other sessions: their tests are not ours
  test: { exclude: [...configDefaults.exclude, '.claude/**'] },
});
