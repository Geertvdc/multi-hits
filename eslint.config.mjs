// Used by packages/*. The mobile app has its own Expo configuration.
import tseslint from 'typescript-eslint';

export default tseslint.config({
  files: ['**/*.ts'],
  extends: [tseslint.configs.strict],
  rules: {
    // Array access is already checked by the compiler; `!` marks places where the index is known.
    '@typescript-eslint/no-non-null-assertion': 'off',
  },
});
