import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"

import { growthWindowDays, vipTiers } from "@/domain/vip"
import { siteQueries } from "@/queries/site"

/**
 * The site's VIP tiers and growth window (built-in defaults until
 * `/api/status` loads).
 */
export function useVipConfig() {
  const config = useQuery(siteQueries.status()).data
  const tiers = useMemo(() => vipTiers(config), [config])
  return { tiers, windowDays: growthWindowDays(config) }
}
