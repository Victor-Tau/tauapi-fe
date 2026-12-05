import { apiClient } from "./request"
import { parseData } from "./schemas/common"
import { statusSchema } from "./schemas/site"

export async function getStatus(signal?: AbortSignal) {
  return parseData(
    statusSchema,
    await apiClient.request("/api/status", { auth: false, signal }),
    "服务器状态"
  )
}
