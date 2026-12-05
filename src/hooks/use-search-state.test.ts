import { describe, expect, it } from "vitest"

import { USAGE_SEARCH } from "@/pages/usage/search"

import { parseSearch } from "./use-search-state"

const parse = (query: string) =>
  parseSearch(USAGE_SEARCH, new URLSearchParams(query))

describe("parseSearch (usage page)", () => {
  it("gives the defaults for an empty query", () => {
    expect(parse("")).toEqual({
      range: { kind: "preset", preset: "7d" },
      model: "",
      key: "",
      view: "success",
      page: 1,
      size: 10,
      log: null,
    })
  })

  it("reads valid values", () => {
    expect(
      parse(
        "range=2026-11-01~2026-11-30&model=gpt-6&key=ci&view=failed&page=3&size=50&log=42"
      )
    ).toEqual({
      range: { kind: "custom", start: "2026-11-01", end: "2026-11-30" },
      model: "gpt-6",
      key: "ci",
      view: "failed",
      page: 3,
      size: 50,
      log: 42,
    })
  })

  it("falls back per field on malformed input (links are user input)", () => {
    const search = parse(
      "range=8d&view=all&page=0&size=30&log=-1&model=" + "x".repeat(201)
    )
    expect(search.range).toEqual({ kind: "preset", preset: "7d" })
    expect(search.view).toBe("success")
    expect(search.page).toBe(1)
    expect(search.size).toBe(10)
    expect(search.log).toBeNull()
    expect(search.model).toBe("")
  })

  it("rejects non-integer numbers", () => {
    expect(parse("page=2.5").page).toBe(1)
    expect(parse("page=abc").page).toBe(1)
    expect(parse("log=1e3").log).toBe(1000)
  })

  it("trims text filters", () => {
    expect(parse("model=%20gpt%20").model).toBe("gpt")
  })
})
