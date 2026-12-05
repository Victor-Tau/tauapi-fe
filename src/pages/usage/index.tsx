import { useEffect, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { useLocation, useNavigate } from "react-router"
import {
  ActivityIcon,
  ChartColumnIcon,
  DatabaseIcon,
  FileTextIcon,
  SearchXIcon,
  WalletIcon,
} from "lucide-react"
import { cn } from "cn"

import { DataPagination, pageCountOf } from "@/components/data-pagination"
import { ErrorAlert } from "@/components/error-alert"
import { PageHeading } from "@/components/page-heading"
import { RefreshButton } from "@/components/refresh-button"
import { IconStatCard } from "@/components/stat-card"
import { TimeRangePicker } from "@/components/time-range-picker"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardAction,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { InputGroup, InputGroupInput } from "@/components/ui/input-group"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { useSearchState } from "@/hooks/use-search-state"
import { useSettledKey } from "@/hooks/use-settled-key"
import type { UsageLog, UsageLogFilters } from "@/api/schemas/usage"
import { formatNumber, formatQuota, formatTokens } from "@/utils/format"
import {
  minuteAnchor,
  resolveRange,
  timeRangeToParam,
  type TimeRange,
} from "@/utils/time-range"
import { keyQueries } from "@/queries/keys"
import { siteQueries } from "@/queries/site"
import { usageQueries } from "@/queries/usage"
import { userQueries } from "@/queries/user"

import {
  ColumnSettings,
  ERROR_COLUMNS,
  ERROR_LOG_TYPE,
  useVisibleColumns,
  ViewButton,
  type CellContext,
} from "./log-columns"
import { LogDetailSheet } from "./log-detail-sheet"
import {
  DEFAULT_RANGE,
  PAGE_SIZES,
  USAGE_SEARCH,
  usageFilters,
} from "./search"

const PAGE_SIZE_ITEMS = PAGE_SIZES.map((size) => ({
  label: `${size} 条/页`,
  value: String(size),
}))
/** Model, key and time filters share one width so they line up. */
const FILTER_WIDTH = "w-full sm:w-44"
/** Typing in a text filter waits this long before querying. */
const TYPING_DELAY_MS = 400

/** Success records are consumption logs (type 2), failures error logs (type 5). */
type View = "success" | "failed"
const VIEWS: { value: View; label: string }[] = [
  { value: "success", label: "成功" },
  { value: "failed", label: "失败" },
]

const captionDate = new Intl.DateTimeFormat("zh-CN", {
  month: "short",
  day: "numeric",
})

/** History state of the entry this page pushes when a record's detail opens. */
const DETAIL_STATE = { usageDetail: true }

function isDetailState(state: unknown): boolean {
  return typeof state === "object" && state !== null && "usageDetail" in state
}

export default function UsagePage() {
  const site = useQuery(siteQueries.status())
  const models = useQuery(userQueries.models())
  const config = site.data
  const location = useLocation()
  const navigate = useNavigate()

  // Filters, page and the open record live in the URL: a refresh or a shared
  // link restores the view, and Back undoes the last change. Every filter
  // applies as soon as it changes; no "apply" step.
  const [search, setSearch] = useSearchState(USAGE_SEARCH)
  const { range, model, key: keyName, view, page, size: pageSize } = search
  const failedView = view === "failed"

  // Presets end at "now", pinned to the minute when the range is chosen, so
  // the query key stays stable until the range changes or the user
  // refreshes (and matches what the sidebar prefetched on hover).
  const rangeParam = timeRangeToParam(range)
  const [anchor, setAnchor] = useState(() => ({
    range: rangeParam,
    at: minuteAnchor(),
  }))
  if (anchor.range !== rangeParam) {
    setAnchor({ range: rangeParam, at: minuteAnchor() })
  }
  const bounds = useMemo(
    () =>
      resolveRange(range, anchor.at) ??
      resolveRange(DEFAULT_RANGE, anchor.at)!,
    [range, anchor.at]
  )

  const keyNames = useQuery(keyQueries.names())
  const modelOptions = models.data ?? []
  // A pick from the model list applies at once. Free text (when the list is
  // unavailable) is a local draft that reaches the URL once typing pauses.
  const [modelDraft, setModelDraft] = useState(model)
  const [syncedModel, setSyncedModel] = useState(model)
  if (syncedModel !== model) {
    // Changed from outside the field (Back, a pick, reset): show it.
    setSyncedModel(model)
    if (modelDraft.trim() !== model) setModelDraft(model)
  }
  useEffect(() => {
    const typed = modelDraft.trim()
    if (typed === model) return
    const id = window.setTimeout(
      () => setSearch({ model: typed, page: 1 }),
      TYPING_DELAY_MS
    )
    return () => window.clearTimeout(id)
  }, [modelDraft, model, setSearch])

  const filters = useMemo(
    () => usageFilters({ model, key: keyName }, bounds),
    [model, keyName, bounds]
  )

  // The list follows the view; the figures above always describe successes.
  const listFilters = useMemo<UsageLogFilters>(
    () => (failedView ? { ...filters, type: ERROR_LOG_TYPE } : filters),
    [filters, failedView]
  )
  const filterKey = `${JSON.stringify(listFilters)}|${pageSize}`

  const logs = useQuery(
    usageQueries.logs({ ...listFilters, p: page, page_size: pageSize })
  )
  const rowsKey = useSettledKey(`${filterKey}|${page}`, !logs.isPlaceholderData)
  const stat = useQuery(usageQueries.stat(filters))
  // No endpoint returns period token totals, so they are summed from the
  // call details themselves (all pages of the current filters).
  const totals = useQuery(usageQueries.totals(filters))
  const sums = totals.data
  // The applied period, shown under the figures it applies to.
  const period = `${captionDate.format(bounds.start_timestamp * 1000)} — ${captionDate.format(bounds.end_timestamp * 1000)}`
  const partial = sums?.complete === false
  const {
    columns: successColumns,
    visible,
    toggle,
    reset: resetColumns,
  } = useVisibleColumns()
  const columns = failedView ? ERROR_COLUMNS : successColumns

  // The open record must be on the current page (there is no single-record
  // endpoint). The last one shown stays mounted while the sheet closes.
  const openLog =
    search.log === null
      ? null
      : (logs.data?.items.find((item) => item.id === search.log) ?? null)
  const [shownLog, setShownLog] = useState<UsageLog | null>(null)
  if (openLog && openLog !== shownLog) setShownLog(openLog)
  // A link to a record that is not on this page is dropped from the URL.
  const staleLog =
    search.log !== null && logs.isSuccess && !logs.isPlaceholderData && !openLog
  useEffect(() => {
    if (staleLog) setSearch({ log: null }, { replace: true })
  }, [staleLog, setSearch])

  function openDetail(log: UsageLog) {
    setSearch({ log: log.id }, { state: DETAIL_STATE })
  }

  function closeDetail() {
    // Opened here: step back, so Back after closing does not reopen it.
    if (isDetailState(location.state)) void navigate(-1)
    else setSearch({ log: null }, { replace: true })
  }

  const context: CellContext = { config, onView: openDetail }

  const total = logs.data?.total ?? 0
  const pageCount = pageCountOf(total, logs.data?.page_size || pageSize)
  const fetching = logs.isFetching || stat.isFetching
  const filtered =
    Boolean(modelDraft.trim() || model || keyName) ||
    rangeParam !== timeRangeToParam(DEFAULT_RANGE)
  const error = logs.error ?? stat.error

  function chooseRange(next: TimeRange) {
    if (!resolveRange(next)) return
    setSearch({ range: next, page: 1 })
  }

  function refresh() {
    // Presets are re-anchored to "now". Within the same minute, or for
    // fixed dates, the bounds do not move, so the same queries reload.
    const at = minuteAnchor()
    const next = resolveRange(range, at)
    if (
      next &&
      (next.start_timestamp !== bounds.start_timestamp ||
        next.end_timestamp !== bounds.end_timestamp)
    ) {
      setAnchor({ range: rangeParam, at })
    } else {
      void logs.refetch()
      void stat.refetch()
      void totals.refetch()
    }
  }

  function resetFilters() {
    setModelDraft("")
    setSearch({ range: DEFAULT_RANGE, model: "", key: "", page: 1 })
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeading title="用量记录" />

      {error && (
        <ErrorAlert
          error={error}
          onRetry={() => {
            if (logs.isError) void logs.refetch()
            if (stat.isError) void stat.refetch()
          }}
          retrying={fetching}
        />
      )}

      <div className="flex flex-col gap-3">
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
          <IconStatCard
            icon={WalletIcon}
            tone="slate"
            label="时段消耗额度"
            value={formatQuota(stat.data?.quota, config)}
            caption={period}
            loading={stat.isPending}
            refreshing={stat.isPlaceholderData}
          />
          <IconStatCard
            icon={ActivityIcon}
            tone="mauve"
            label="成功请求数"
            value={
              sums ? `${formatNumber(sums.requests)}${partial ? "+" : ""}` : "—"
            }
            caption={period}
            loading={totals.isPending}
            refreshing={totals.isPlaceholderData}
          />
          <IconStatCard
            icon={FileTextIcon}
            tone="sage"
            label="总 Token"
            value={
              sums ? formatTokens(sums.inputTokens + sums.outputTokens) : "—"
            }
            caption={
              sums
                ? `输入 ${formatTokens(sums.inputTokens)} / 输出 ${formatTokens(sums.outputTokens)}`
                : undefined
            }
            loading={totals.isPending}
            refreshing={totals.isPlaceholderData}
          />
          <IconStatCard
            icon={DatabaseIcon}
            tone="sand"
            label="缓存 Token"
            value={sums ? formatTokens(sums.cacheReadTokens, 1) : "—"}
            caption={
              partial
                ? `仅统计前 ${formatNumber(sums?.requests)} 条`
                : "缓存读取命中"
            }
            loading={totals.isPending}
            refreshing={totals.isPlaceholderData}
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>调用明细</CardTitle>
          <CardAction>
            <ToggleGroup
              variant="outline"
              size="sm"
              spacing={0}
              value={[view]}
              onValueChange={(value) => {
                if (value[0] === "success" || value[0] === "failed") {
                  setSearch({ view: value[0], page: 1 })
                }
              }}
              aria-label="记录类型"
            >
              {VIEWS.map((item) => (
                <ToggleGroupItem key={item.value} value={item.value}>
                  {item.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {/* One row: filters on the left (same width), actions on the
              right; every control is h-9. */}
          <div
            role="search"
            aria-label="筛选调用明细"
            className="flex flex-wrap items-center gap-2"
          >
            <div className={FILTER_WIDTH}>
              {modelOptions.length ? (
                <Combobox
                  items={modelOptions}
                  value={model || null}
                  onValueChange={(value: string | null) =>
                    setSearch({ model: value ?? "", page: 1 })
                  }
                >
                  <ComboboxInput
                    aria-label="模型"
                    placeholder="全部模型"
                    className="w-full"
                    showClear={Boolean(model)}
                  />
                  <ComboboxContent>
                    <ComboboxEmpty>没有匹配的模型</ComboboxEmpty>
                    <ComboboxList>
                      {(item: string) => (
                        <ComboboxItem key={item} value={item}>
                          {item}
                        </ComboboxItem>
                      )}
                    </ComboboxList>
                  </ComboboxContent>
                </Combobox>
              ) : (
                <InputGroup>
                  <InputGroupInput
                    aria-label="模型"
                    placeholder="全部模型"
                    maxLength={200}
                    value={modelDraft}
                    onChange={(event) => setModelDraft(event.target.value)}
                  />
                </InputGroup>
              )}
            </div>
            <div className={FILTER_WIDTH}>
              <Combobox
                items={keyNames.data ?? []}
                value={keyName || null}
                onValueChange={(value: string | null) =>
                  setSearch({ key: value ?? "", page: 1 })
                }
              >
                <ComboboxInput
                  aria-label="API 密钥"
                  placeholder="全部密钥"
                  className="w-full"
                  showClear={Boolean(keyName)}
                />
                <ComboboxContent>
                  <ComboboxEmpty>
                    {keyNames.isPending
                      ? "正在读取密钥…"
                      : keyNames.isError
                        ? "无法读取密钥列表"
                        : "没有匹配的密钥"}
                  </ComboboxEmpty>
                  <ComboboxList>
                    {(item: string) => (
                      <ComboboxItem key={item} value={item}>
                        {item}
                      </ComboboxItem>
                    )}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
            </div>
            <TimeRangePicker
              value={range}
              onChange={chooseRange}
              maxDays={config?.log_max_range_days}
              className={FILTER_WIDTH}
            />
            {filtered && (
              <Button variant="ghost" onClick={resetFilters}>
                重置筛选
              </Button>
            )}
            <div className="ml-auto flex items-center gap-2">
              <RefreshButton
                fetching={fetching}
                label="刷新"
                onRefresh={refresh}
              />
              {!failedView && (
                <ColumnSettings
                  visible={visible}
                  onToggle={toggle}
                  onReset={resetColumns}
                />
              )}
            </div>
          </div>

          {logs.isPending ? (
            <div className="flex flex-col gap-2">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-12 w-full" />
              ))}
            </div>
          ) : logs.data?.items.length ? (
            <div
              className="refreshing"
              data-refreshing={logs.isPlaceholderData}
              aria-busy={logs.isPlaceholderData || undefined}
            >
              <Table className="whitespace-nowrap">
                <TableHeader>
                  <TableRow>
                    {columns.map((column) => (
                      <TableHead
                        key={column.id}
                        className={cn(column.align === "right" && "text-right")}
                      >
                        {column.label}
                      </TableHead>
                    ))}
                    {/* Pinned: the table scrolls sideways when many fields
                        are shown, the detail button stays reachable. */}
                    <TableHead className="sticky right-0 w-12 bg-card text-center shadow-[-12px_0_12px_-12px_var(--border)]">
                      操作
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody key={rowsKey} className="swap-in">
                  {logs.data.items.map((log) => (
                    <TableRow
                      key={log.id}
                      className="group/row border-0 even:bg-row-alt"
                    >
                      {columns.map((column) => (
                        <TableCell
                          key={column.id}
                          className={cn(
                            "py-3",
                            column.align === "right" && "text-right"
                          )}
                        >
                          {column.cell(log, context)}
                        </TableCell>
                      ))}
                      <TableCell className="sticky right-0 bg-card py-3 text-center shadow-[-12px_0_12px_-12px_var(--border)]">
                        {/* The pinned cell is opaque; these layers repeat the
                            row's zebra tint and hover tint on top of it. */}
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 group-even/row:bg-row-alt"
                        />
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 transition-colors duration-150 group-hover/row:bg-nav-hover"
                        />
                        <span className="relative">
                          <ViewButton log={log} onView={context.onView} />
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : logs.isSuccess ? (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <SearchXIcon />
                </EmptyMedia>
                <EmptyTitle>
                  {failedView
                    ? "这个范围里，没有失败的调用"
                    : "这个范围里，还没有调用记录"}
                </EmptyTitle>
                <EmptyDescription>
                  尝试调整时间范围、模型或密钥名称，也可以稍后再来查看。
                </EmptyDescription>
              </EmptyHeader>
              {filtered && (
                <EmptyContent>
                  <Button variant="outline" onClick={resetFilters}>
                    重置筛选
                  </Button>
                </EmptyContent>
              )}
            </Empty>
          ) : (
            <Empty>
              <EmptyHeader>
                <EmptyMedia variant="icon">
                  <ChartColumnIcon />
                </EmptyMedia>
                <EmptyTitle>暂时无法读取用量记录</EmptyTitle>
              </EmptyHeader>
            </Empty>
          )}
        </CardContent>
        {total > 0 && (
          <CardFooter>
            <DataPagination
              summary={`共 ${formatNumber(total)} 条`}
              controls={
                <Select
                  items={PAGE_SIZE_ITEMS}
                  value={String(pageSize)}
                  onValueChange={(value) => {
                    const size = PAGE_SIZES.find((item) => String(item) === value)
                    if (size) setSearch({ size, page: 1 })
                  }}
                >
                  <SelectTrigger size="sm" aria-label="每页条数">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      {PAGE_SIZE_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              }
              page={page}
              pageCount={pageCount}
              onPageChange={(next) => setSearch({ page: next })}
              disabled={logs.isFetching}
            />
          </CardFooter>
        )}
      </Card>

      <LogDetailSheet
        log={openLog ?? shownLog}
        open={openLog !== null}
        onOpenChange={(open) => {
          if (!open) closeDetail()
        }}
        onOpenChangeComplete={(open) => {
          if (!open) setShownLog(null)
        }}
        config={config}
      />
    </div>
  )
}
