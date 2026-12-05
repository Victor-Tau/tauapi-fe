import type { TopUpInfo } from "@/api/schemas/wallet"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import type { SiteStatus } from "@/api/schemas/site"

import { RedeemSection } from "./redeem-section"
import { StripeTopUpSection } from "./stripe-top-up-section"

/** Every way to add balance: redeeming a code, then online payment if enabled. */
export function TopUpCard({
  config,
  info,
  className,
}: {
  config: SiteStatus | undefined
  info: TopUpInfo | undefined
  className?: string
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>余额充值</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <RedeemSection config={config} topUpLink={info?.topup_link} />
        {info?.enable_stripe_topup && (
          <>
            <Separator />
            <StripeTopUpSection config={config} info={info} />
          </>
        )}
      </CardContent>
    </Card>
  )
}
