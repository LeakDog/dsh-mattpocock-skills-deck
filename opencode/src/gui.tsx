import { Plugin } from '@opencode/plugin/gui'
import { setupDeckMain } from './deck-main.ts'
import { setupDeckWindow } from './deck-window.tsx'

export default Plugin.define({ setup: setupDeckWindow, main: setupDeckMain })
