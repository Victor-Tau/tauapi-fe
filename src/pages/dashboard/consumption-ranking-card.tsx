import { useQuery } from "@tanstack/react-query";
import { TrophyIcon } from "lucide-react";

import { errorMessage } from "@/api/errors";
import type { MonthlyRanking } from "@/api/schemas/usage";
import { AvatarFrame } from "@/components/avatar-frame";
import { PebbleAvatar } from "@/components/pebble-avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { useVipConfig } from "@/hooks/use-vip-config";
import { cn } from "@/lib/utils";
import { VipBadge } from "@/pages/profile/vip-badges";
import { usageQueries } from "@/queries/usage";
import { formatTokens } from "@/utils/format";

/** Medal colours for the top 3 (the gold / silver / bronze of the VIP frames). */
const MEDALS: Record<number, string> = {
  1: "bg-[#fde68a] text-[#8a5a0b]",
  2: "bg-[#e2e8f0] text-[#475569]",
  3: "bg-[#f3c9a8] text-[#7c3f1d]",
};

/** The ranking's calendar month ("12月"): the server's, else Beijing time now. */
function monthLabel(month: string | undefined): string {
  const match = month?.match(/^\d{4}-(\d{2})$/);
  if (match) return `${Number(match[1])}月`;
  return new Intl.DateTimeFormat("zh-CN", {
    month: "numeric",
    timeZone: "Asia/Shanghai",
  }).format(new Date());
}

/** Adds thousands separators to the server's fixed-point amount ("12345.60"). */
function groupDigits(amount: string): string {
  const [whole, fraction] = amount.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

function formatAmount(data: MonthlyRanking, amount: string): string {
  if (data.currency === "TOKENS") return formatTokens(Number(amount));
  return `${data.currency_symbol}${groupDigits(amount)}`;
}

export function ConsumptionRankingCard({ className }: { className?: string }) {
  const ranking = useQuery(usageQueries.monthlyRanking());
  const data = ranking.data;
  const { tiers } = useVipConfig();
  // No badge for custom groups (null) or a level the site does not define.
  const tierOf = (level: number | null | undefined) =>
    level == null ? undefined : tiers.find((tier) => tier.level === level);

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{monthLabel(data?.month)}消费排行榜</CardTitle>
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
          // One grid for the whole list; each row is a subgrid, so rank,
          // avatar, name, badge and amount sit in the same columns on every
          // row regardless of name length or badge width.
          <ol className="grid grid-cols-[1.5rem_auto_minmax(0,max-content)_auto_minmax(max-content,1fr)] gap-x-3 gap-y-0.5">
            {data.entries.map((entry) => {
              const tier = tierOf(entry.vip_level);
              return (
                <li
                  key={entry.rank}
                  className="col-span-full grid h-11 grid-cols-subgrid items-center rounded-lg px-2 odd:bg-row-alt"
                >
                  <span
                    className={cn(
                      "flex size-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                      MEDALS[entry.rank] ?? "text-muted-foreground",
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
                  {/* Monospaced so every masked name is the same width. */}
                  <span className="min-w-0 truncate font-mono text-[13px] font-medium">
                    {entry.username_initial}
                    <span
                      className="text-muted-foreground"
                      aria-label="（部分隐藏）"
                    >
                      ***
                    </span>
                    {entry.username_final}
                  </span>
                  <span className="flex">
                    {tier && (
                      <VipBadge tier={tier} short className="tabular-nums" />
                    )}
                  </span>
                  <span className="text-right font-medium tabular-nums">
                    {formatAmount(data, entry.amount)}
                  </span>
                </li>
              );
            })}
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
  );
}
