import { z } from 'zod'
import { ApiError } from '../errors'

/**
 * Response schemas are the single source of truth for API data: every type
 * the UI uses is `z.infer`-ed from the schema that validates it, so a type
 * cannot drift from what is actually checked at runtime.
 *
 * Modules under `schemas/` never import the ApiClient, so the client itself
 * can depend on them (auth bundle, encryption config) without a cycle.
 */

export const number = z.number().finite()
export const integer = number.int()
export const nonnegative = integer.nonnegative()

/** One page of a list endpoint. */
export interface PageData<T> {
  page: number
  page_size: number
  total: number
  items: T[]
}

export function pageSchema<T>(item: z.ZodType<T>): z.ZodType<PageData<T>> {
  return z.object({
    page: integer.positive(),
    page_size: integer.positive(),
    total: nonnegative,
    // Go nil slices are encoded as null; missing items is still a contract error.
    items: z
      .array(item)
      .nullable()
      .transform((items) => items ?? []),
  })
}

/** `[]` for a null list (Go nil slice), still rejecting a missing one. */
export function listSchema<T>(item: z.ZodType<T>): z.ZodType<T[]> {
  return z
    .array(item)
    .nullable()
    .transform((items) => items ?? [])
}

export function parseData<T>(
  schema: z.ZodType<T>,
  data: unknown,
  label: string
): T {
  const result = schema.safeParse(data)
  if (!result.success) {
    // Paths are safe diagnostics; zod issues may carry sensitive input, so never expose them.
    const fields = result.error.issues
      .slice(0, 3)
      .map((issue) => issue.path.join('.') || 'data')
      .join('、')
    throw new ApiError(
      `${label}的数据结构与当前接口契约不一致（${fields}），请检查部署版本。`,
      200,
      'INVALID_RESPONSE'
    )
  }
  return result.data
}
