import { useQuery, type UseQueryResult } from "@tanstack/react-query"
import { ChevronRightIcon, TrophyIcon } from "lucide-react"

import { errorMessage } from "@/api/errors"
import type { SiteStatus } from "@/api/schemas/site"
import type { MonthlyRanking } from "@/api/schemas/usage"
import { AvatarFrame } from "@/components/avatar-frame"
import { PebbleAvatar } from "@/components/pebble-avatar"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/components/ui/popover"
import { Skeleton } from "@/components/ui/skeleton"
import { useVipConfig } from "@/hooks/use-vip-config"
import { cn } from "@/lib/utils"
import { VipBadge } from "@/pages/profile/vip-badges"
import { usageQueries } from "@/queries/usage"
import { YUAN, formatQuota, formatTokens, quotaAmount } from "@/utils/format"

import { MaskToggle } from "./mask-toggle"

/**
 * Gold / silver / bronze for the top 3: the rank disc in the list and the
 * medal ring round the card's avatars share one colour each. Deliberately
 * not the VIP frames, which mark the account's level rather than its rank.
 */
const MEDALS: Record<number, { disc: string; ring: string }> = {
  1: { disc: "bg-[#fde68a] text-[#8a5a0b]", ring: "border-[#fde68a]" },
  2: { disc: "bg-[#e2e8f0] text-[#475569]", ring: "border-[#e2e8f0]" },
  3: { disc: "bg-[#f3c9a8] text-[#7c3f1d]", ring: "border-[#f3c9a8]" },
}

/** The ranking's calendar month ("12月"): the server's, else Beijing time now. */
function monthLabel(month: string | undefined): string {
  const match = month?.match(/^\d{4}-(\d{2})$/)
  if (match) return `${Number(match[1])}月`
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    timeZone: "Asia/Shanghai",
  }).format(new Date())
}

function formatAmount(data: MonthlyRanking, amount: string): string {
  if (data.currency === "TOKENS") return formatTokens(Number(amount))
  // The server's fixed-point text is shown as is (no thousands separators).
  const symbol = data.currency_symbol === "¥" ? YUAN : data.currency_symbol
  return `${symbol}${amount}`
}

/** The user's place: a rank among the top 10, or not on the list. */
type Standing = { rank: number } | "unranked"

/**
 * Where the user's own spend sits against the top 10: a rank ("本月第 3
 * 名"), unranked (no spend, or below 10th place), or null when the two
 * amounts are not in the same currency.
 * The ranking and the user's total come from different server aggregates,
 * so this is a comparison of amounts, not a lookup of the user's row.
 */
function standing(
  data: MonthlyRanking,
  quota: number,
  config: SiteStatus | undefined
): Standing | null {
  if (quota <= 0) return "unranked"
  const { amount, unit } = quotaAmount(quota, config)
  const sameUnit =
    data.currency === "TOKENS"
      ? unit === "quota"
      : unit === data.currency ||
        (data.currency === "CUSTOM" && unit === data.currency_symbol)
  if (amount == null || !sameUnit) return null
  // The ranking's amounts carry 2 decimals; compare at the same precision.
  const mine = Math.round(amount * 100) / 100
  const amounts = data.entries.map((entry) => Number(entry.amount))
  const ahead = amounts.filter((value) => value > mine).length
  if (amounts.length < 10 || ahead < amounts.length) {
    return { rank: ahead + 1 }
  }
  return "unranked"
}

function RankAvatar({
  entry,
  className,
}: {
  entry: MonthlyRanking["entries"][number]
  className?: string
}) {
  return (
    <AvatarFrame level={entry.vip_level} size="sm">
      {/* The server sends the resolved look, so the ID is unused. */}
      <PebbleAvatar id={0} pebble={entry.pebble} className={className} />
    </AvatarFrame>
  )
}

/**
 * This month's spend (dashboard KPI row): the user's own total, where it
 * stands, and the top 3 avatars. Clicking drops down the top 10; clicking
 * the figure or the rank (or any amount in the list) hides it instead.
 */
export function MonthlySpendCard({
  spend,
  spendLoading,
  config,
  hidden,
  onToggleHidden,
  className,
}: {
  /** Raw quota spent this Beijing month. */
  spend: number | undefined
  spendLoading: boolean
  config: SiteStatus | undefined
  /** The dashboard's masked figures: "monthSpend", "monthRank", "ranking". */
  hidden: ReadonlySet<string>
  onToggleHidden: (key: string) => void
  className?: string
}) {
  const ranking = useQuery(usageQueries.monthlyRanking())
  const data = ranking.data
  const month = monthLabel(data?.month)
  const place =
    data && spend !== undefined ? standing(data, spend, config) : null

  return (
    <Popover>
      <PopoverTrigger
        nativeButton={false}
        render={
          <Card
            className={cn(
              "cursor-pointer gap-2 px-5 py-5 text-left outline-none select-none",
              "transition-shadow duration-200 hover:shadow-float data-popup-open:shadow-float",
              "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              className
            )}
          />
        }
        aria-label={`${month}消费，查看前十名`}
      >
        <div className="flex min-h-8 items-center gap-2 text-sm text-muted-foreground">
          <TrophyIcon aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 truncate">{month}消费</span>
          <ChevronRightIcon
            aria-hidden="true"
            className="ml-auto size-4 shrink-0 transition-transform duration-200 group-data-popup-open/card:rotate-90"
          />
        </div>
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex h-10 items-center">
              {spendLoading ? (
                <Skeleton className="h-8 w-32 rounded-lg bg-sk-strong" />
              ) : (
                <span className="min-w-0 truncate text-3xl leading-10 font-semibold tracking-[-0.4px] tabular-nums">
                  {/* Isolated: a click on the figure hides it rather than
                      opening the ranking. */}
                  <MaskToggle
                    variant="value"
                    label={`${month}消费`}
                    hidden={hidden.has("monthSpend")}
                    onToggle={() => onToggleHidden("monthSpend")}
                    isolate
                  >
                    {formatQuota(spend, config)}
                  </MaskToggle>
                </span>
              )}
            </div>
            <div className="flex min-h-5 items-center text-sm text-muted-foreground tabular-nums">
              {spendLoading || ranking.isPending ? (
                <Skeleton className="h-4 w-24 rounded-md bg-sk-soft" />
              ) : (
                // Spans the row so the rank's click target is not clipped.
                <span className="min-w-0 flex-1 truncate">
                  {place === null ? (
                    "点击查看前十名"
                  ) : place === "unranked" ? (
                    "你还没有上榜哦"
                  ) : (
                    <>
                      本月第{" "}
                      <MaskToggle
                        variant="caption"
                        label="本月排名"
                        hidden={hidden.has("monthRank")}
                        onToggle={() => onToggleHidden("monthRank")}
                        isolate
                      >
                        {place.rank}
                      </MaskToggle>{" "}
                      名
                    </>
                  )}
                </span>
              )}
            </div>
          </div>
          {/* Top 3, first on top; the card-coloured rim separates them. */}
          {data && data.entries.length > 0 && (
            <span aria-hidden="true" className="flex shrink-0 items-center">
              {data.entries.slice(0, 3).map((entry, index) => (
                <span
                  key={entry.rank}
                  className="relative -ml-2.5 rounded-full bg-card p-0.5 first:ml-0"
                  style={{ zIndex: 3 - index }}
                >
                  {/* Medal ring by rank, not the VIP frame. */}
                  <span
                    className={cn(
                      "flex rounded-full border-[3px]",
                      MEDALS[entry.rank]?.ring ?? "border-transparent"
                    )}
                  >
                    <PebbleAvatar
                      id={0}
                      pebble={entry.pebble}
                      className="size-8"
                    />
                  </span>
                </span>
              ))}
            </span>
          )}
        </div>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        // Always drop down from the card, even when that means scrolling.
        collisionAvoidance={{ side: "none" }}
        className="w-[min(380px,calc(100vw-2rem))] gap-2 p-3"
      >
        <PopoverTitle className="px-2 pt-1 text-sm text-muted-foreground">
          {month}消费前十
        </PopoverTitle>
        <RankingBody
          ranking={ranking}
          amountsHidden={hidden.has("ranking")}
          onToggleAmounts={() => onToggleHidden("ranking")}
        />
      </PopoverContent>
    </Popover>
  )
}

/**
 * The top 10 list with its loading, error and empty states. Clicking any
 * amount hides (or shows) the whole amount column.
 */
function RankingBody({
  ranking,
  amountsHidden,
  onToggleAmounts,
}: {
  ranking: UseQueryResult<MonthlyRanking>
  amountsHidden: boolean
  onToggleAmounts: () => void
}) {
  const data = ranking.data
  const { tiers } = useVipConfig()
  // No badge for custom groups (null) or a level the site does not define.
  const tierOf = (level: number | null | undefined) =>
    level == null ? undefined : tiers.find((tier) => tier.level === level)

  if (ranking.isPending) {
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 6 }, (_, index) => (
          <Skeleton key={index} className="h-10 w-full" />
        ))}
      </div>
    )
  }
  if (ranking.isError) {
    return (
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
    )
  }
  if (!data || !data.entries.length) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <TrophyIcon />
          </EmptyMedia>
          <EmptyTitle>本月暂无消费记录</EmptyTitle>
          <EmptyDescription>产生消费后会在这里上榜。</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  return (
    // One grid for the whole list; each row is a subgrid, so rank,
    // avatar, name, badge and amount sit in the same columns on every
    // row regardless of name length or badge width.
    <ol className="grid grid-cols-[1.5rem_auto_minmax(0,max-content)_auto_minmax(max-content,1fr)] gap-x-3 gap-y-0.5">
      {data.entries.map((entry) => {
        const tier = tierOf(entry.vip_level)
        return (
          <li
            key={entry.rank}
            className="col-span-full grid h-11 grid-cols-subgrid items-center rounded-lg px-2 odd:bg-row-alt"
          >
            <span
              className={cn(
                "flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                MEDALS[entry.rank]?.disc ?? "text-muted-foreground"
              )}
              aria-label={`第 ${entry.rank} 名`}
            >
              {entry.rank}
            </span>
            <RankAvatar entry={entry} className="size-7" />
            {/* Monospaced so every masked name is the same width. */}
            <span className="min-w-0 truncate font-mono text-[13px] font-medium">
              {entry.username_initial}
              <span className="text-muted-foreground" aria-label="（部分隐藏）">
                ***
              </span>
              {entry.username_final}
            </span>
            <span className="flex">
              {tier && <VipBadge tier={tier} short className="tabular-nums" />}
            </span>
            {/* The whole cell is the click target. */}
            <span className="flex self-stretch font-medium tabular-nums">
              <MaskToggle
                variant="cell"
                label={`第 ${entry.rank} 名消费`}
                hidden={amountsHidden}
                onToggle={onToggleAmounts}
              >
                {formatAmount(data, entry.amount)}
              </MaskToggle>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
