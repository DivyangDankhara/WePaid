// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/*'] },
  {
    rules: {
      // The phone is a client of /api/v1: shared formatting, schemas and the typed client, never the
      // use cases or ports (the server enforces every rule). See packages/core/README.md.
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '^@wepaid/core/(?!domain/|application/(?:dto|validation)$|api/client$)',
              message: 'The app may import @wepaid/core domain/*, application/{dto,validation} and api/client only.',
            },
          ],
        },
      ],
    },
  },
]);
