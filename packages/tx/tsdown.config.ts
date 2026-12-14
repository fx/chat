import { fileURLToPath } from 'node:url'
import { defineConfig } from 'tsdown'

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url))

export default defineConfig({
  entry: { 'chat-tx': 'src/index.ts' },
  format: ['esm'],
  platform: 'neutral',
  target: 'es2022',
  alias: {
    '@fx-/chat-core/json': source('../core/src/json.ts'),
    '@fx-/chat-core': source('../core/src/index.ts'),
    '@fx-/chat-lines': source('../lines/src/index.ts'),
  },
  dts: true,
  clean: true,
  treeshake: true,
  outDir: 'dist',
})
