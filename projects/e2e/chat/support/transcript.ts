import type { TestInfo } from "@playwright/test"
import type { Reply } from "./channels.ts"
import type { DbFailure } from "./db-expect.ts"
import type { RuleResult } from "./rules.ts"
import type { Scenario } from "./scenario.ts"
import { chatModelInfo } from "./env.ts"

export class Transcript {
  turns: {
    role: "user" | "assistant" | "time"
    at: string
    text?: string
    attachment?: string
    reply?: Reply
    failures?: RuleResult[]
    dbDiff?: DbFailure[]
    expected?: unknown
    db?: unknown
  }[] = []
  usage: unknown = []
  constructor(
    readonly scenario: Scenario,
    readonly channel: string,
    readonly repeat: number,
    readonly variant?: string
  ) {}
  user(text: string, attachment?: string) {
    this.turns.push({ role: "user", at: new Date().toISOString(), text, attachment })
  }
  bot(reply: Reply) {
    const turn = {
      role: "assistant" as const,
      at: new Date().toISOString(),
      reply,
      failures: [] as RuleResult[],
      dbDiff: [] as DbFailure[],
      db: undefined as unknown,
      expected: undefined as unknown
    }
    this.turns.push(turn)
    return turn
  }
  async attach(info: TestInfo) {
    await info.attach("transcript", {
      contentType: "application/json",
      body: Buffer.from(
        JSON.stringify(
          {
            id: this.scenario.id,
            title: this.scenario.title,
            source: this.scenario.source,
            ref: this.scenario.ref,
            knownGaps: this.scenario.knownGaps,
            catalog: this.scenario.catalog,
            channel: this.channel,
            repeat: this.repeat,
            variant: this.variant,
            models: chatModelInfo,
            usage: this.usage,
            turns: this.turns
          },
          null,
          2
        )
      )
    })
  }
}
