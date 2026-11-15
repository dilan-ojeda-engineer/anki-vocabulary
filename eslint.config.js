import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';
import refresh from 'eslint-plugin-react-refresh';

// Layer rules from docs/ARCHITECTURE.md. Each entry lists imports a layer
// must not use; lint fails when a file crosses a boundary.
const node = {
  group: ['node:*'],
  message: 'This layer must not use Node APIs.',
};
const desktop = {
  group: ['electron', '**/main/*', '**/preload/*', '**/renderer/*'],
  message: 'The Electron shell is separate from this layer.',
};
const server = {
  group: ['**/server/*'],
  message: 'Only the local server may use server modules.',
};
const integrations = {
  group: ['**/integrations/*', '**/integrations/**'],
  message: 'Only the local server may call Anki or provider integrations.',
};
const web = {
  group: ['**/web/*', '**/web/**', 'react', 'react-dom', 'react-dom/*'],
  message: 'Server-side and shared code must not depend on the browser UI.',
};
const restrict = (...patterns) => ({
  'no-restricted-imports': ['error', { patterns }],
});

export default tseslint.config(
  {
    ignores: [
      'node_modules/**',
      'out/**',
      'dist/**',
      'release/**',
      '.tools/**',
      'test-results/**',
      'playwright-report/**',
      'coverage/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/{renderer,web}/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': hooks, 'react-refresh': refresh },
    rules: {
      ...hooks.configs.recommended.rules,
      'react-refresh/only-export-components': 'error',
    },
  },

  // Type-aware checks for application and test code.
  {
    files: ['src/**/*.{ts,tsx}', 'tests/**/*.ts'],
    languageOptions: {
      parserOptions: {
        project: [
          './tsconfig.node.json',
          './tsconfig.web.json',
          './tsconfig.test.json',
        ],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
    },
  },

  // Size and complexity limits. Files that already exceeded them on
  // 2026-11-15 are listed as known debt; remove a file from the list when it
  // is split. Do not add new files to the list.
  {
    files: ['src/**/*.{ts,tsx}'],
    ignores: [
      'src/experiments/**',
      'src/integrations/anki/reconcile.ts',
      'src/server/audio-cache.ts',
      'src/server/audio-service.ts',
      'src/server/card-import.ts',
      'src/server/delivery-service.ts',
      'src/server/elevenlabs.ts',
      'src/server/http.ts',
      'src/server/note-update-service.ts',
      'src/server/workspace.ts',
      'src/shared/contracts/profile.ts',
      'src/web/src/App.tsx',
      'src/web/src/AudioSelection.tsx',
      'src/web/src/CardReview.tsx',
      'src/web/src/ExistingNotesPanel.tsx',
      'src/web/src/SpeechSettings.tsx',
      'src/web/src/UpdateAudio.tsx',
      'src/web/src/api.ts',
    ],
    rules: {
      complexity: ['error', 15],
      'max-depth': ['error', 4],
      'max-params': ['error', 4],
      'max-lines': [
        'error',
        { max: 400, skipBlankLines: true, skipComments: true },
      ],
    },
  },

  // Layer boundaries.
  {
    files: ['src/web/**/*.{ts,tsx}', 'src/renderer/**/*.{ts,tsx}'],
    rules: restrict(node, server, integrations, {
      group: ['electron', '**/main/*', '**/preload/*'],
      message:
        'The browser UI talks to the server only through typed commands.',
    }),
  },
  {
    files: ['src/shared/**/*.ts', 'src/profiles/**/*.ts'],
    rules: restrict(node, desktop, server, integrations, web, {
      group: ['vite'],
      message: 'Shared contracts and profiles must stay free of build tools.',
    }),
  },
  {
    files: ['src/integrations/**/*.ts'],
    rules: restrict(desktop, server, web),
  },
  {
    files: ['src/server/**/*.ts'],
    rules: restrict(desktop, web),
  },
);
