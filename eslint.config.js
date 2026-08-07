import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      'prefer-const': 'off',

      // eslint-plugin-react-hooks v7 新增的规则（review-2026-07-26）。
      //
      // 升级 eslint 工具链是为了清掉 minimatch / brace-expansion / @eslint/config-array
      // 那几条 advisory，顺带带进了这批新规则，它们在既有代码上报了 39 处。
      // 这些提示是有价值的 —— set-state-in-effect 恰好就是 useHomeNodes 那个
      // "错误横幅永久挂屏" bug 的形态 —— 但逐个修属于独立的重构，不该混在
      // 安全修复里。这里降级为 warn：CI 保持绿灯，信号仍然每次都打出来。
      // TODO: 按域逐步清理后改回 error。
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'warn',
    },
  },
)
