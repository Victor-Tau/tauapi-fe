import { apiClient } from "./request"
import { parseData } from "./schemas/common"
import { noticeSchema, statusSchema } from "./schemas/site"

export async function getStatus(signal?: AbortSignal) {
  return parseData(
    statusSchema,
    await apiClient.request("/api/status", { auth: false, signal }),
    "服务器状态"
  )
}

/** Public and independent of `announcements_enabled`; "" when no notice is set. */
export async function getNotice(signal?: AbortSignal) {
  return parseData(
    noticeSchema,
    await apiClient.request("/api/notice", { auth: false, signal }),
    "公告"
  )
}
