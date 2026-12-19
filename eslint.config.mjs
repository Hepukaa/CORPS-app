import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'src/**/*', 'public/**/*', 'private-docs/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
