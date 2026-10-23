import { assertChatEnvironment } from "../chat/support/env.ts"
assertChatEnvironment()
await import("./chat-fixtures.mjs")
await import("./prepare.mjs")
