import type { Rpc } from '@opencode/plugin/rpc'
import { Schema } from 'effect'

// 调用时指定会话所在目录，让 OpenCode 使用该项目的模型配置。
export const DeckNaming = {
  id: 'mattpocock-skills-deck.naming',
  methods: {
    summarize: {
      input: Schema.toStandardSchemaV1(Schema.Struct({
        sessionID: Schema.String,
        prompt: Schema.String,
        model: Schema.Struct({ id: Schema.String, providerID: Schema.String }),
      })),
      output: Schema.toStandardSchemaV1(Schema.Struct({ text: Schema.String })),
    },
  },
  events: {},
} as const satisfies Rpc.PortableDefinition
