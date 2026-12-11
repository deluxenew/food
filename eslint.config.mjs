// @ts-check
// Генерируется модулем @nuxt/eslint при `nuxt prepare`.
import withNuxt from './.nuxt/eslint.config.mjs';

export default withNuxt({
  rules: {
    // Нейтральный стиль: только корректность кода, без Opinionated-форматирования.
    'vue/multi-word-component-names': 'off',
    'vue/require-default-prop': 'off',
    'vue/html-self-closing': 'off',
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
  },
});