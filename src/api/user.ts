import { z } from "zod"
import { ApiError } from "./errors"
import { apiClient } from "./request"
import { listSchema, parseData } from "./schemas/common"
import { groupsSchema, selfSchema, type PebbleConfig } from "./schemas/user"
import { queryString } from "./shared"

export async function getSelf(signal?: AbortSignal) {
  return parseData(
    selfSchema,
    await apiClient.request("/api/user/self", { signal }),
    "个人资料"
  )
}

export async function getUserModels(group?: string, signal?: AbortSignal) {
  return parseData(
    listSchema(z.string()),
    await apiClient.request(`/api/user/models${queryString({ group })}`, {
      signal,
    }),
    "可用模型"
  )
}

/**
 * The server also lists the account's own user group (e.g. "VIP0-大学生优惠",
 * desc "User group"), which only drives pricing — keys can't target it.
 */
const USER_GROUP_DESCS = new Set(["User group", "用户分组"])

export async function getSelfGroups(signal?: AbortSignal) {
  const groups = parseData(
    groupsSchema,
    await apiClient.request("/api/user/self/groups", { signal }),
    "可用分组"
  )
  return Object.fromEntries(
    Object.entries(groups).filter(
      ([, group]) => !USER_GROUP_DESCS.has(group.desc ?? "")
    )
  )
}

/** Renames the account's display name (the server allows at most 20 characters). */
export async function updateDisplayName(name: string) {
  const value = name.trim()
  if (!value) throw new ApiError("显示名称不能为空。", 400, "VALIDATION_ERROR")
  if ([...value].length > 20)
    throw new ApiError("显示名称最多 20 个字符。", 400, "VALIDATION_ERROR")
  await apiClient.request("/api/user/self", {
    method: "PUT",
    body: { display_name: value },
  })
}

/** Saves the custom Pebble avatar; null restores the default picked from the user ID. */
export async function updatePebble(pebble: PebbleConfig | null) {
  await apiClient.request("/api/user/self", {
    method: "PUT",
    body: { pebble },
  })
}
