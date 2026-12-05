import { describe, expect, it } from "vitest"

import { logSchema } from "@/api/schemas/usage"

import { cacheWriteTokens, parseLogOther, tokenBreakdown } from "./log-other"

/** A usage record as the server sends it (`other` is a JSON string). */
const log = (fields: Record<string, unknown>, other?: object) =>
  logSchema.parse({
    id: 1,
    created_at: 1_764_900_000,
    type: 2,
    ...fields,
    ...(other ? { other: JSON.stringify(other) } : {}),
  })

describe("parseLogOther", () => {
  it("turns malformed or missing metadata into {}", () => {
    expect(parseLogOther(undefined)).toEqual({})
    expect(parseLogOther("{not json")).toEqual({})
    expect(parseLogOther("[1, 2]")).toEqual({})
  })

  it("keeps only known fields of the expected type", () => {
    expect(
      parseLogOther(
        JSON.stringify({
          cache_tokens: 10,
          frt: "fast",
          group_ratio: null,
          usage_semantic: "  anthropic ",
          claude: "yes",
          unknown: 1,
          billing_tokens: { p: 5, c: "x" },
        })
      )
    ).toEqual({
      cache_tokens: 10,
      usage_semantic: "anthropic",
      billing_tokens: { p: 5 },
    })
  })
})

describe("cacheWriteTokens", () => {
  it("prefers the normalised total, then the 5m/1h split, then the legacy field", () => {
    expect(
      cacheWriteTokens(
        log({}, { cache_write_tokens: 7, cache_creation_tokens: 99 })
      )
    ).toBe(7)
    expect(
      cacheWriteTokens(
        log(
          {},
          {
            cache_creation_tokens_5m: 3,
            cache_creation_tokens_1h: 4,
            cache_creation_tokens: 99,
          }
        )
      )
    ).toBe(7)
    expect(cacheWriteTokens(log({}, { cache_creation_tokens: 9 }))).toBe(9)
    expect(cacheWriteTokens(log({}))).toBe(0)
  })
})

describe("tokenBreakdown", () => {
  it("takes cached input out of prompt_tokens (OpenAI semantics)", () => {
    expect(
      tokenBreakdown(
        log(
          { prompt_tokens: 1_000, completion_tokens: 50 },
          { cache_tokens: 200, cache_write_tokens: 100 }
        )
      )
    ).toEqual({
      normalInput: 700,
      output: 50,
      cacheRead: 200,
      cacheWrite: 100,
      total: 1_050,
    })
  })

  it("keeps prompt_tokens as is when it already excludes cache (Anthropic)", () => {
    expect(
      tokenBreakdown(
        log(
          { prompt_tokens: 1_000, completion_tokens: 50 },
          { cache_tokens: 200, usage_semantic: "anthropic" }
        )
      )
    ).toMatchObject({ normalInput: 1_000, cacheRead: 200, total: 1_250 })
  })

  it("never goes negative when cache exceeds the prompt", () => {
    expect(
      tokenBreakdown(log({ prompt_tokens: 10 }, { cache_tokens: 50 }))
    ).toMatchObject({ normalInput: 0 })
  })

  it("uses the counts tiered billing priced, when logged", () => {
    expect(
      tokenBreakdown(
        log(
          { prompt_tokens: 9_999, completion_tokens: 9_999 },
          { billing_tokens: { p: 100, c: 20, cr: 5, cc: 1, cc1h: 2 } }
        )
      )
    ).toEqual({
      normalInput: 100,
      output: 20,
      cacheRead: 5,
      cacheWrite: 3,
      total: 128,
    })
  })

  it("has nothing to break down without token counts", () => {
    expect(tokenBreakdown(log({}))).toBeNull()
  })
})
