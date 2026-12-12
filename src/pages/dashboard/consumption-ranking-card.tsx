import { useQuery } from "@tanstack/react-query"
import { TrophyIcon } from "lucide-react"

import { errorMessage } from "@/api/errors"
import type { MonthlyRanking } from "@/api/schemas/usage"
import { AvatarFrame } from "@/components/avatar-frame"
import { PebbleAvatar } from "@/components/pebble-avatar"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { cn } from "@/lib/utils"
import { usageQueries } from "@/queries/usage"
import { formatTokens } from "@/utils/format"

/** Medal colours for the top 3 (the gold / silver / bronze of the VIP frames). */
const MEDALS: Record<number, string> = {
  1: "bg-[#fde68a] text-[#8a5a0b]",
  2: "bg-[#e2e8f0] text-[#475569]",
  3: "bg-[#f3c9a8] text-[#7c3f1d]",
}

/** "2026-12" → "2026 年 12 月"; anything unexpected reads "本月". */
function monthLabel(month: string | undefined): string {
  const match = month?.match(/^(\d{4})-(\d{2})$/)
  return match ? `${match[1]} 年 ${Number(match[2])} 月` : "本月"
}

/** Adds thousands separators to the server's fixed-point amount ("12345.60"). */
function groupDigits(amount: string): string {
  const [whole, fraction] = amount.split(".")
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")
  return fraction === undefined ? grouped : `${grouped}.${fraction}`
}

function formatAmount(data: MonthlyRanking, amount: string): string {
  if (data.currency === "TOKENS") return formatTokens(Number(amount))
  return `${data.currency_symbol}${groupDigits(amount)}`
}

export function ConsumptionRankingCard() {
  const ranking = useQuery(usageQueries.monthlyRanking())
  const data = ranking.data

  return (
    <Card>
      <CardHeader>
        <CardTitle>消费排行榜</CardTitle>
        <CardDescription>
          {monthLabel(data?.month)}消费 Top 10（北京时间）
        </CardDescription>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col">
        {ranking.isPending ? (
          <div className="flex flex-col gap-2">
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        ) : ranking.isError ? (
          <Empty>
            <EmptyHeader>
              <EmptyTitle>排行榜加载失败</EmptyTitle>
              <EmptyDescription>{errorMessage(ranking.error)}</EmptyDescription>
            </EmptyHeader>
            <Button
              variant="outline"
              size="sm"
              disabled={ranking.isFetching}
              onClick={() => void ranking.refetch()}
            >
              重试
            </Button>
          </Empty>
        ) : data && data.entries.length ? (
          <ol className="flex flex-col gap-0.5">
            {data.entries.map((entry) => (
              <li
                key={entry.rank}
                className="flex items-center gap-3 rounded-lg px-2 py-1.5 odd:bg-row-alt"
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                    MEDALS[entry.rank] ?? "text-muted-foreground"
                  )}
                  aria-label={`第 ${entry.rank} 名`}
                >
                  {entry.rank}
                </span>
                <AvatarFrame level={entry.vip_level} size="sm">
                  {/* The server sends the resolved look, so the ID is unused. */}
                  <PebbleAvatar
                    id={0}
                    pebble={entry.pebble}
                    className="size-7"
                  />
                </AvatarFrame>
                <span className="min-w-0 flex-1 truncate font-medium">
                  {entry.username_initial}
                  <span
                    className="text-muted-foreground"
                    aria-label="（已隐藏）"
                  >
                    ***
                  </span>
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {formatAmount(data, entry.amount)}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <TrophyIcon />
              </EmptyMedia>
              <EmptyTitle>本月暂无消费记录</EmptyTitle>
              <EmptyDescription>产生消费后会在这里上榜。</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </CardContent>
    </Card>
  )
}
