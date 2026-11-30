import { gui } from '@opencode/plugin/gui/vite'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'

const clientEntry = fileURLToPath(new URL('../package/lib/client.js', import.meta.url))
const hostEntry = fileURLToPath(new URL('../package/lib/index.js', import.meta.url))

function sourceRevision() {
  const root = fileURLToPath(new URL('../', import.meta.url))
  if (!existsSync(new URL('../.git', import.meta.url))) return ''
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return ''
  }
}

// 保留原版界面代码，只把 DSH 的模块注册替换成 OpenCode 可以调用的工厂。
function deckClient(): Plugin {
  const id = '\0virtual:deck-client'
  return {
    name: 'deck-client',
    resolveId(source) {
      if (source === 'virtual:deck-client') return id
    },
    async load(source) {
      if (source !== id) return
      this.addWatchFile(clientEntry)
      const code = await readFile(clientEntry, 'utf8')
      const registration = 'window.__ModuleLoader__.load({'
      const factory = 'factory: (require) => {'
      if (!code.includes(registration) || !code.includes(factory) || !/\}\)\s*$/.test(code)) {
        this.error('原版 Deck 客户端的模块入口已变化，请检查适配。')
      }
      return code.replace(registration, 'const deckClient = {')
        .replace(factory, 'factory: (require, { setTimeout, clearTimeout, setInterval, clearInterval }) => {')
        .replace(/\}\)\s*$/, '}\nexport default deckClient.factory\n')
    },
  }
}

export default defineConfig({
  define: {
    __DECK_HOST_ENTRY__: JSON.stringify(hostEntry),
    __DECK_SOURCE_REVISION__: JSON.stringify(sourceRevision()),
    // React 由插件打包；Electron 窗口的插件运行域没有全局 process。
    'process.env.NODE_ENV': JSON.stringify('production'),
  },
  plugins: [deckClient(), ...gui()],
})
