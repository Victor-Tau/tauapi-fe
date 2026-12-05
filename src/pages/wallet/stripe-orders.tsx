import { useQuery } from "@tanstack/react-query"
import { ReceiptTextIcon } from "lucide-react"

import { getRecentTopUpOrders } from "@/api/user"
import { ErrorAlert } from "@/components/error-alert"
import { Badge } from "@/components/ui/badge"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { queryKeys } from "@/lib/query"
import type { SiteStatus } from "@/types/api"
import { formatQuota, formatUnixSeconds } from "@/utils/format"

const ORDER_STATUS: Record<
  string,
  { label: string; variant: "success" | "warning" | "danger" | "neutral" }
> = {
  pending: { label: "等待支付确认", variant: "warning" },
  success: { label: "已到账", variant: "success" },
  failed: { label: "支付失败", variant: "danger" },
  expired: { label: "订单已过期", variant: "neutral" },
}

/** The Stripe orders among the latest top-up orders, with their status. */
export function StripeOrders({ config }: { config: SiteStatus | undefined }) {
  const orders = useQuery({
    queryKey: queryKeys.topUpOrders,
    queryFn: ({ signal }) => getRecentTopUpOrders(signal),
  })
  const rows =
    orders.data?.filter(
      (order) => (order.payment_provider || order.payment_method) === "stripe"
    ) ?? []

  if (orders.isError)
    return (
      <ErrorAlert
        error={orders.error}
        onRetry={() => void orders.refetch()}
        retrying={orders.isFetching}
      />
    )

  if (orders.isPending)
    return (
      <div className="flex flex-col gap-2">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-12 w-full" />
        ))}
      </div>
    )

  if (!rows.length)
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ReceiptTextIcon />
          </EmptyMedia>
          <EmptyTitle>暂无 Stripe 订单</EmptyTitle>
          <EmptyDescription>
            最近 10 笔充值订单中没有 Stripe 订单。
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    )

  return (
    <Table className="whitespace-nowrap">
      <TableHeader>
        <TableRow>
          <TableHead>时间</TableHead>
          <TableHead>状态</TableHead>
          <TableHead className="text-right">充值额度</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((order) => {
          const status = ORDER_STATUS[order.status]
          return (
            <TableRow key={order.id} className="border-0 even:bg-row-alt">
              <TableCell className="py-3 text-muted-foreground tabular-nums">
                {formatUnixSeconds(order.create_time)}
              </TableCell>
              <TableCell className="py-3">
                <Badge variant={status?.variant ?? "neutral"}>
                  {status?.label ?? "状态未知"}
                </Badge>
              </TableCell>
              <TableCell className="py-3 text-right font-medium tabular-nums">
                {formatQuota(
                  config?.quota_per_unit
                    ? order.money * config.quota_per_unit
                    : null,
                  config
                )}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
