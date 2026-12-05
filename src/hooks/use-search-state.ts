import { useCallback, useMemo } from "react"
import { useSearchParams, type NavigateOptions } from "react-router"
import { z } from "zod"

/**
 * One piece of page state kept in the URL query string. `schema` validates
 * the raw text (a link is user input: anything malformed falls back to
 * `fallback`); `format` turns a value back into text. The fallback itself is
 * never written, so default views keep a clean URL.
 */
export interface SearchField<T> {
  schema: z.ZodType<T>
  fallback: T
  format?(value: T): string
}

type Values<F> = { [K in keyof F]: F[K] extends SearchField<infer T> ? T : never }

export const searchField = {
  text: (max = 200): SearchField<string> => ({
    schema: z.string().trim().max(max),
    fallback: "",
  }),
  /** A positive integer (pages, record IDs), or `fallback`. */
  int: <T extends number | null>(fallback: T): SearchField<number | T> => ({
    schema: z.coerce.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    fallback,
  }),
  oneOf: <const T extends string>(
    values: readonly [T, ...T[]],
    fallback: T
  ): SearchField<T> => ({ schema: z.enum(values), fallback }),
  /** Integers from a fixed set (page sizes, log types). */
  intOneOf: <const T extends number>(
    values: readonly T[],
    fallback: T
  ): SearchField<T> => ({
    schema: z.coerce
      .number()
      .refine((value) => values.includes(value as T))
      .transform((value) => value as T),
    fallback,
  }),
  custom: <T>(
    parse: (raw: string) => T | null,
    format: (value: T) => string,
    fallback: T
  ): SearchField<T> => ({
    schema: z.string().transform((raw, ctx) => {
      const value = parse(raw)
      if (value === null) {
        ctx.addIssue({ code: "custom", message: "invalid" })
        return z.NEVER
      }
      return value
    }),
    fallback,
    format,
  }),
}

function formatField<T>(field: SearchField<T>, value: T): string {
  return field.format ? field.format(value) : String(value)
}

/** Reads `fields` from `params`; exported for prefetching the default view. */
export function parseSearch<F extends Record<string, SearchField<unknown>>>(
  fields: F,
  params: URLSearchParams
): Values<F> {
  const values: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(fields)) {
    const raw = params.get(key)
    const parsed = raw === null ? null : field.schema.safeParse(raw)
    values[key] = parsed?.success ? parsed.data : field.fallback
  }
  return values as Values<F>
}

/**
 * Page state (filters, page, open detail) in the URL, so a refresh or a
 * shared link restores the view and Back undoes the last change. `fields`
 * must be a module-level constant. Keys not in `fields` are left untouched.
 *
 * Updates push a history entry by default; pass `{ replace: true }` for
 * changes the user should not step back through.
 */
export function useSearchState<F extends Record<string, SearchField<unknown>>>(
  fields: F
) {
  const [params, setParams] = useSearchParams()
  const values = useMemo(() => parseSearch(fields, params), [fields, params])

  const update = useCallback(
    (patch: Partial<Values<F>>, options?: NavigateOptions) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const [key, value] of Object.entries(patch)) {
            const field = fields[key] as SearchField<unknown> | undefined
            if (!field) continue
            const text = formatField(field, value)
            if (value === null || text === formatField(field, field.fallback)) {
              next.delete(key)
            } else {
              next.set(key, text)
            }
          }
          return next
        },
        { preventScrollReset: true, ...options }
      )
    },
    [fields, setParams]
  )

  return [values, update] as const
}
