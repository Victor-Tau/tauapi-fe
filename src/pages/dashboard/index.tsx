import { Fragment, useMemo, useState } from "react"
import {
  ActivityIcon,
  ChartColumnIcon,
  FileCodeIcon,
  FileJsonIcon,
  PlusIcon,
  WalletIcon,
} from "lucide-react"
import { Link } from "react-router"
import { useQuery, useQueryClient } from "@tanstack/react-query"

import type { TrendUnit } from "@/api/usage"
import type { UsageHour } from "@/domain/usage-hours"
import { ErrorAlert } from "@/components/error-alert"
import { CopyButton } from "@/components/copy-button"
import { PageHeading } from "@/components/page-heading"
import { RefreshButton } from "@/components/refresh-button"
import { Sparkline, type SparkPoint } from "@/components/sparkline"
import { SummaryStatCard } from "@/components/stat-card"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useAuth } from "@/hooks/use-auth"
import {
  CLAUDE_CODE_SETTINGS,
  CODEX_CONFIG,
  KEY_PLACEHOLDER,
  SDK_BASE_URL,
} from "@/lib/endpoint"
import { formatNumber, formatQuota } from "@/utils/format"
import {
  beijingMonthRange,
  exceedsMaxRange,
  resolvePreset,
} from "@/utils/time-range"
import { siteQueries } from "@/queries/site"
import { usageQueries } from "@/queries/usage"
import { userQueries } from "@/queries/user"

import { AnnouncementsCard } from "./announcements-card"
import { MonthlySpendCard } from "./consumption-ranking-card"
import { MaskToggle } from "./mask-toggle"
import { TokenTrendChart, TokenTrendSummary } from "./token-trend-card"

const PERIODS = {
  today: {
    label: "今天",
    preset: "today",
    unit: "hour",
  },
  "7d": {
    label: "7 天",
    preset: "7d",
    unit: "day",
  },
  "30d": {
    label: "30 天",
    preset: "30d",
    unit: "day",
  },
} as const satisfies Record<
  string,
  {
    label: string
    preset: "today" | "7d" | "30d"
    unit: TrendUnit
  }
>

type Period = keyof typeof PERIODS

const hourLabel = new Intl.DateTimeFormat("zh-CN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
})

/**
 * Today's hours as sparkline points. The last hour is still running, so its
 * heading says so ("08:00 至今"): a low end is not a drop.
 */
function hourlyPoints(
  hours: readonly UsageHour[],
  value: (hour: UsageHour) => number,
  format: (value: number) => string,
): SparkPoint[] {
  return hours.map((hour, index) => {
    const time = hourLabel.format(hour.start * 1000)
    return {
      title: index === hours.length - 1 ? `${time} 至今` : time,
      value: value(hour),
      text: format(value(hour)),
    }
  })
}

function isPeriod(value: unknown): value is Period {
  return typeof value === "string" && value in PERIODS
}

export default function DashboardPage() {
  const queryClient = useQueryClient()
  const { user } = useAuth()
  const self = useQuery(userQueries.self())
  const site = useQuery(siteQueries.status())
  const [period, setPeriod] = useState<Period>("today")
  // A fixed range per selection: presets end at "now", so it must not be
  // recomputed on every render or every render would be a new query.
  const [range, setRange] = useState(() => resolvePreset("today"))
  // Figures the user has masked by clicking them (e.g. while sharing the
  // screen); each figure has its own key, so they hide one at a time.
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set())

  function toggleHidden(key: string) {
    setHidden((current) => {
      const next = new Set(current)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }

  const { unit } = PERIODS[period]
  const trend = useQuery(usageQueries.trend(range, unit))

  const config = site.data
  const profile = self.data ?? user
  // "Today" is fixed per visit (it ends at "now"); refresh moves it forward.
  const [todayRange, setTodayRange] = useState(() => resolvePreset("today"))
  const today = useQuery(usageQueries.hourly(todayRange))
  // Hour by hour, beside today's two figures (same response as the totals).
  const hours = today.data?.hours
  const spendPoints = useMemo(
    () =>
      hours &&
      hourlyPoints(
        hours,
        (hour) => hour.quota,
        (quota) => formatQuota(quota, config),
      ),
    [hours, config],
  )
  const requestPoints = useMemo(
    () => hours && hourlyPoints(hours, (hour) => hour.requests, formatNumber),
    [hours],
  )
  // This Beijing month's spend (the ranking's month); it may exceed the
  // site's range limit, so it is summed in windows once the limit is known.
  const [monthRange, setMonthRange] = useState(() => beijingMonthRange())
  const monthSpend = useQuery({
    ...usageQueries.longRangeTotals(monthRange, config?.log_max_range_days),
    enabled: !site.isPending,
  })
  const monthSpendLoading =
    monthSpend.isPending &&
    (site.isPending || monthSpend.fetchStatus !== "idle")

  const failing = [today, monthSpend, trend, site].filter(
    (query) => query.isError,
  )
  const fetching = [self, today, monthSpend, trend, site].some(
    (q) => q.isFetching,
  )

  function selectPeriod(next: Period) {
    setPeriod(next)
    setRange(resolvePreset(PERIODS[next].preset))
  }

  function refresh() {
    setRange(resolvePreset(PERIODS[period].preset))
    setTodayRange(resolvePreset("today"))
    setMonthRange(beijingMonthRange())
    void queryClient.invalidateQueries({
      queryKey: userQueries.self().queryKey,
    })
    void queryClient.invalidateQueries({
      queryKey: usageQueries.monthlyRanking().queryKey,
    })
    // Announcements come with the site status.
    void site.refetch()
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title={`欢迎回来，${profile?.display_name || profile?.username || "你"}`}
      >
        <RefreshButton
          fetching={fetching}
          label="刷新总览"
          onRefresh={refresh}
        />
      </PageHeading>

      {failing[0] && (
        <ErrorAlert
          error={failing[0].error}
          onRetry={() => failing.forEach((query) => void query.refetch())}
          retrying={failing.some((query) => query.isFetching)}
        />
      )}

      <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-[repeat(3,minmax(0,1fr))_380px]">
        {[
          {
            key: "balance",
            icon: WalletIcon,
            label: "可用余额",
            value: formatQuota(self.data?.quota, config),
            loading: self.isPending,
            caption: (
              <Link
                to="/wallet"
                className="underline underline-offset-4 hover:text-foreground"
              >
                去充值
              </Link>
            ),
            captionLoading: false,
            trend: undefined,
          },
          {
            key: "used",
            icon: ChartColumnIcon,
            label: "今日消费",
            value: today.data ? formatQuota(today.data.quota, config) : "—",
            loading: today.isPending,
            caption: (
              <>
                累计消费{" "}
                <MaskToggle
                  variant="caption"
                  label="累计消费"
                  hidden={hidden.has("usedTotal")}
                  onToggle={() => toggleHidden("usedTotal")}
                >
                  {formatQuota(self.data?.used_quota, config)}
                </MaskToggle>
              </>
            ),
            captionLoading: self.isPending,
            trend: spendPoints && {
              points: spendPoints,
              name: "今日消费逐小时走势",
              label: "消费",
            },
          },
          {
            key: "requests",
            icon: ActivityIcon,
            label: "今日请求",
            value: today.data ? formatNumber(today.data.requests) : "—",
            loading: today.isPending,
            caption: (
              <>
                累计{" "}
                <MaskToggle
                  variant="caption"
                  label="累计请求"
                  hidden={hidden.has("requestsTotal")}
                  onToggle={() => toggleHidden("requestsTotal")}
                >
                  {formatNumber(self.data?.request_count)}
                </MaskToggle>{" "}
                次请求
              </>
            ),
            captionLoading: self.isPending,
            trend: requestPoints && {
              points: requestPoints,
              name: "今日请求逐小时走势",
              label: "请求",
            },
          },
        ].map((card) => (
          <SummaryStatCard
            key={card.key}
            icon={card.icon}
            label={card.label}
            value={
              <MaskToggle
                variant="value"
                label={card.label}
                hidden={hidden.has(card.key)}
                onToggle={() => toggleHidden(card.key)}
              >
                {card.value}
              </MaskToggle>
            }
            caption={card.caption}
            trend={
              card.trend && (
                // A masked figure keeps its line but not the line's values.
                <Sparkline
                  {...card.trend}
                  interactive={!hidden.has(card.key)}
                />
              )
            }
            loading={card.loading}
            captionLoading={card.captionLoading}
          />
        ))}
        <MonthlySpendCard
          spend={monthSpend.data?.quota}
          spendLoading={monthSpendLoading}
          config={config}
          hidden={hidden}
          onToggleHidden={toggleHidden}
        />
      </div>

      {/* The trend spans the full width; below it the announcements and the
          quick start share a row, so both end on one line (the announcements
          scroll inside their card). Narrower, the cards stack. */}
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card className="min-w-0 xl:col-span-2">
          <CardHeader>
            {/* As tall as the period toggle beside it, so the two line up. */}
            <CardTitle className="flex min-h-9 items-center">
              用量趋势
            </CardTitle>
            {/* Only when the server truncated the logs. */}
            {trend.data?.complete === false && (
              <CardDescription>记录过多，仅统计了最近 30000 条</CardDescription>
            )}
            <CardAction>
              <ToggleGroup
                variant="outline"
                size="sm"
                spacing={0}
                value={[period]}
                onValueChange={(value) => {
                  if (isPeriod(value[0])) selectPeriod(value[0])
                }}
                aria-label="趋势时段"
              >
                {(Object.keys(PERIODS) as Period[]).map((key) => {
                  // The server rejects ranges beyond its log range limit.
                  const tooLong = exceedsMaxRange(
                    resolvePreset(PERIODS[key].preset),
                    config?.log_max_range_days,
                  )
                  return (
                    <ToggleGroupItem
                      key={key}
                      value={key}
                      disabled={tooLong}
                      title={
                        tooLong
                          ? `最大查询范围为 ${config?.log_max_range_days} 天`
                          : undefined
                      }
                    >
                      {PERIODS[key].label}
                    </ToggleGroupItem>
                  )
                })}
              </ToggleGroup>
            </CardAction>
          </CardHeader>
          <CardContent
            className="refreshing flex flex-col gap-5"
            data-refreshing={trend.isPlaceholderData}
            aria-busy={trend.isPlaceholderData || undefined}
          >
            <TokenTrendSummary trend={trend.data} loading={trend.isPending} />
            <TokenTrendChart trend={trend.data} loading={trend.isPending} />
          </CardContent>
        </Card>

        <AnnouncementsCard config={config} loading={site.isPending} />
        <QuickStartCard />
      </div>
    </div>
  )
}

/** Steps to make the first call: a key, the endpoint, client configs. */
function QuickStartCard({ className }: { className?: string }) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>快速开始</CardTitle>
      </CardHeader>
      <CardContent>
        <ol className="flex flex-col gap-5">
          <QuickStep
            index={1}
            title="创建专属密钥"
            body="按应用设置额度与模型权限。"
          >
            <Button
              variant="outline"
              size="sm"
              className="self-start"
              nativeButton={false}
              render={<Link to="/keys?create=1" />}
            >
              <PlusIcon data-icon="inline-start" />
              添加 API 密钥
            </Button>
          </QuickStep>
          <QuickStep
            index={2}
            title="接入兼容 SDK"
            body="在客户端配置密钥和调用地址。"
          >
            <EndpointField label="调用地址" url={SDK_BASE_URL} />
          </QuickStep>
          <QuickStep
            index={3}
            title="配置 Claude Code / Codex"
            body="复制配置示例，替换为你的 API 密钥即可使用。"
          >
            <div className="flex flex-wrap gap-2">
              <ConfigExampleDialog
                icon={<FileJsonIcon data-icon="inline-start" />}
                label="Claude Code 配置"
                title="Claude Code 配置示例"
                description="保存为 ~/.claude/settings.json，并将 ANTHROPIC_AUTH_TOKEN 替换为你的 API 密钥。"
                config={CLAUDE_CODE_SETTINGS}
              />
              <ConfigExampleDialog
                icon={<FileCodeIcon data-icon="inline-start" />}
                label="Codex 配置"
                title="Codex 配置示例"
                description="保存为 ~/.codex/config.toml，并将 experimental_bearer_token 替换为你的 API 密钥。"
                config={CODEX_CONFIG}
              />
            </div>
          </QuickStep>
        </ol>
      </CardContent>
    </Card>
  )
}

function QuickStep({
  index,
  title,
  body,
  note,
  children,
}: {
  index: number
  title: string
  body: string
  note?: string
  children: React.ReactNode
}) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-nav-active text-xs font-medium tabular-nums">
        {index}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="font-medium">{title}</span>
          <span className="text-muted-foreground">{body}</span>
          {note && <span className="text-[#D08A2A]">{note}</span>}
        </div>
        {children}
      </div>
    </li>
  )
}

function EndpointField({ label, url }: { label: string; url: string }) {
  return (
    <div className="flex min-h-9 min-w-0 items-center gap-1 rounded-lg bg-row-alt py-1.5 pr-1 pl-3">
      <code className="min-w-0 flex-1 font-mono text-[13px] leading-snug whitespace-nowrap">
        {url}
      </code>
      <CopyButton
        variant="ghost"
        size="icon-sm"
        className="shrink-0 text-muted-foreground"
        aria-label={`复制${label}`}
        title={label}
        text={url}
        what={label}
      />
    </div>
  )
}

/** A client config example (Claude Code, Codex) pointing at this API. */
function ConfigExampleDialog({
  icon,
  label,
  title,
  description,
  config,
}: {
  icon: React.ReactNode
  label: string
  title: string
  description: string
  config: string
}) {
  return (
    <Dialog>
      <DialogTrigger
        render={<Button variant="outline" size="sm" className="self-start" />}
      >
        {icon}
        {label}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="relative min-h-0 overflow-hidden rounded-lg bg-row-alt">
          <pre className="max-h-[60svh] overflow-auto p-3 pr-12 font-mono text-[13px] leading-relaxed">
            {config.split(KEY_PLACEHOLDER).map((part, index) => (
              <Fragment key={index}>
                {index > 0 && (
                  <mark className="rounded bg-warning-bg px-1 font-semibold text-warning-text">
                    {KEY_PLACEHOLDER}
                  </mark>
                )}
                {part}
              </Fragment>
            ))}
          </pre>
          <CopyButton
            variant="ghost"
            size="icon-sm"
            className="absolute top-1.5 right-1.5 text-muted-foreground"
            aria-label="复制配置"
            text={config}
            what="配置"
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
