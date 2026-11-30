import { Ipc } from '@opencode/plugin/gui'
import { Schema } from 'effect'

// 原版面板已有自己的端点与返回值协议；OpenCode 只负责桌面窗口和主进程间的传输。
export const DeckIpc = Ipc.define({
  id: 'mattpocock-skills-deck.desktop',
  methods: {
    call: {
      input: Schema.Struct({ endpoint: Schema.String, payload: Schema.optional(Schema.Unknown) }),
      output: Schema.Unknown,
    },
    checkForkUpdate: {
      output: Schema.Literals(['current', 'available', 'local-ahead', 'diverged', 'unknown-build']),
    },
  },
  events: { namingChanged: Schema.Null },
})
