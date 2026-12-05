import { useEffect, useRef, useState } from "react"
import {
  focusManager,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import { ExternalLinkIcon, LockIcon } from "lucide-react"

import { errorMessage } from "@/api/errors"
import type { TopUpInfo } from "@/api/schemas/wallet"
import { createStripeCheckout, getStripeQuote } from "@/api/wallet"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldError } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import type { SiteStatus } from "@/api/schemas/site"
import { formatQuota } from "@/utils/format"
import { accountTier, rebateText, tierLabel, type VipTier } from "@/domain/vip"
import { userQueries } from "@/queries/user"
import { walletQueries } from "@/queries/wallet"
import { useVipConfig } from "@/hooks/use-vip-config"

const MIN_TOP_UP_AMOUNT = 10
const MAX_TOP_UP_AMOUNT = 10_000
const PRESET_AMOUNTS = [10, 20, 50, 100]
/** Toggle value that reveals the custom amount input. */
const OTHER = "other"

/** Money in the Stripe price's currency: HKD shows as "HK$11.80". */
function money(value: number, currency: string) {
  return new Intl.NumberFormat("zh-CN", { style: "currency", currency }).format(
    value
  )
}

/** "以港币支付": the Stripe charge currency in words. */
function currencyName(currency: string) {
  if (currency === "HKD") return "港币"
  try {
    return (
      new Intl.DisplayNames("zh-CN", { type: "currency" }).of(currency) ??
      currency
    )
  } catch {
    return currency
  }
}

/**
 * A top-up amount in the site's display unit, without the trailing zeros
 * balances carry: 40 shows as "¥40" rather than "¥40.000".
 */
function amountLabel(
  amount: number,
  config: SiteStatus | undefined,
  multiplier: number
) {
  if (!config?.quota_per_unit) return String(amount)
  return formatQuota((amount / multiplier) * config.quota_per_unit, config)
    .replace(/(\.\d*?)0+(?=\D*$)/, "$1")
    .replace(/\.(?=\D*$)/, "")
}

/**
 * What one display unit costs at Stripe (e.g. "¥1 ≈ HK$1.18"), from the
 * Stripe price the backend reports. Only for currency displays: a quota unit
 * has no meaningful price of its own.
 */
function stripeRate(config: SiteStatus | undefined, currency: string) {
  const price = config?.stripe_unit_price
  if (!price) return null
  if (config.quota_display_type === "USD")
    return `$1 ≈ ${money(price, currency)}`
  const usdRate = config.usd_exchange_rate
  if (config.quota_display_type === "CNY" && usdRate && usdRate > 0)
    return `¥1 ≈ ${money(price / usdRate, currency)}`
  return null
}

const cents = (value: number) => Math.round(value * 100) / 100

/**
 * The VIP rebate the backend already folded into the quote's subtotal
 * (Price × quantity × tier ratio), so the receipt can show list price minus
 * discount. The list price comes from the Stripe unit price when that
 * reproduces the quote, otherwise it is backed out of the tier ratio.
 */
function vipDiscount(
  subtotal: number,
  units: number,
  tier: VipTier | undefined,
  unitPrice: number | undefined
) {
  if (!tier || tier.ratio >= 1 || subtotal <= 0) return null
  const listed = unitPrice ? cents(units * unitPrice) : undefined
  const original =
    listed !== undefined &&
    Math.abs(cents(listed * tier.ratio) - subtotal) <= 0.01
      ? listed
      : cents(subtotal / tier.ratio)
  const discount = cents(original - subtotal)
  return discount > 0 ? { original, discount } : null
}

/**
 * Stripe checkout: pick an amount, then confirm the quoted price in a dialog
 * before the order is created. Its orders are listed in the bill.
 */
export function StripeTopUpSection({
  config,
  info,
}: {
  config: SiteStatus | undefined
  info: TopUpInfo
}) {
  const queryClient = useQueryClient()
  const { tiers } = useVipConfig()
  const tier = accountTier(useQuery(userQueries.self()).data, tiers)
  const discounted = tier !== undefined && tier.ratio < 1
  const customRef = useRef<HTMLInputElement>(null)
  // Null until the user picks: the first option is selected up front.
  const [picked, setPicked] = useState<string | null>(null)
  const [custom, setCustom] = useState("")
  const [open, setOpen] = useState(false)
  // Set once a checkout page is opened, so returning to the tab refreshes.
  const [paying, setPaying] = useState(false)
  const quote = useMutation({ mutationFn: getStripeQuote })
  const checkout = useMutation({
    mutationFn: createStripeCheckout,
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: walletQueries.orders().queryKey,
      })
    },
  })
  const checkoutLink = checkout.data

  useEffect(() => {
    if (!paying) return
    return focusManager.subscribe((focused) => {
      if (!focused) return
      void queryClient.invalidateQueries({
        queryKey: walletQueries.orders().queryKey,
      })
      void queryClient.invalidateQueries({
        queryKey: userQueries.self().queryKey,
      })
      void queryClient.invalidateQueries({
        queryKey: walletQueries.growthAll(),
      })
      void queryClient.invalidateQueries({
        queryKey: walletQueries.balanceLogsAll(),
      })
    })
  }, [paying, queryClient])

  const multiplier =
    config?.quota_display_type === "TOKENS" ? (config.quota_per_unit ?? 1) : 1
  // The server minimum still applies when it is above the page's own floor.
  const minimum = Math.max(
    MIN_TOP_UP_AMOUNT,
    info.stripe_min_topup * multiplier
  )
  const available = minimum <= MAX_TOP_UP_AMOUNT
  const presets = PRESET_AMOUNTS.filter(
    (option) => option >= minimum && option <= MAX_TOP_UP_AMOUNT
  )
  const options = [...presets.map(String), OTHER]
  const choice =
    picked !== null && options.includes(picked) ? picked : options[0]
  const isOther = choice === OTHER
  const input = isOther ? custom : choice
  const amount = Number(input)
  const valid =
    /^\d+$/.test(input) &&
    Number.isSafeInteger(amount) &&
    amount >= minimum &&
    amount <= MAX_TOP_UP_AMOUNT
  const customInvalid = isOther && custom !== "" && !valid
  const range = `${minimum}-${MAX_TOP_UP_AMOUNT}`
  // What the order adds to the balance, in the site's display unit, with one
  // decimal: "¥50.0" rather than "¥50.000".
  const credited = config?.quota_per_unit
    ? formatQuota(
        (amount / multiplier) * config.quota_per_unit,
        config
      ).replace(/(\.\d)\d+(?=\D*$)/, "$1")
    : String(amount)

  const quoted = quote.isSuccess ? quote.data : null
  const vip = quoted
    ? vipDiscount(
        quoted.subtotal,
        amount / multiplier,
        tier,
        config?.stripe_unit_price
      )
    : null
  // Before the VIP discount: "HK$59.50 (¥50)".
  const listPrice = vip?.original ?? quoted?.subtotal ?? 0
  const topUp = amountLabel(amount, config, multiplier)
  const fee = info.stripe_service_fee
  const currency =
    quoted?.currency ?? config?.stripe_currency ?? fee?.currency ?? "HKD"
  const rate = stripeRate(config, currency)
  // Only a hint: the dialog's quote decides what is charged.
  const feeHint =
    fee && valid
      ? amount < fee.waivedFrom
        ? {
            waived: false,
            text: `小额服务费 ${money(fee.amount, fee.currency)} · 再充 ${amountLabel(fee.waivedFrom - amount, config, multiplier)} 免收`,
          }
        : {
            waived: true,
            text: `满 ${amountLabel(fee.waivedFrom, config, multiplier)} 免小额服务费`,
          }
      : null

  function choose(value: string) {
    setPicked(value)
    if (value === OTHER) {
      // Wait for the input to leave `inert` and start unfolding.
      requestAnimationFrame(() => customRef.current?.focus())
    }
  }

  function startPayment() {
    if (!valid) return
    quote.reset()
    checkout.reset()
    setOpen(true)
    quote.mutate(amount)
  }

  return (
    <section
      aria-labelledby="stripe-top-up-heading"
      className="flex flex-col gap-3"
    >
      <div className="flex min-h-7 items-center gap-2">
        <h3 id="stripe-top-up-heading" className="font-medium">
          在线充值
        </h3>
        <Badge variant="outline">Stripe</Badge>
      </div>
      {available ? (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            startPayment()
          }}
        >
          <Field data-invalid={customInvalid || undefined} className="gap-3">
            <SegmentedAmounts
              options={options}
              value={choice}
              onChange={choose}
            />
            <div className="motion-expand" data-open={isOther}>
              {/* The padding keeps the focus ring clear of the clipping edge. */}
              <div inert={!isOther} className="-m-1 p-1">
                <div className="flex flex-col gap-2">
                  <Input
                    ref={customRef}
                    id="stripe-top-up-amount"
                    inputMode="numeric"
                    maxLength={5}
                    value={custom}
                    onChange={(event) => setCustom(event.target.value.trim())}
                    placeholder={`输入 ${range} 之间的整数金额`}
                    aria-label="自定义充值金额"
                    aria-invalid={customInvalid || undefined}
                    autoComplete="off"
                    className="h-10 rounded-lg tabular-nums"
                  />
                  {customInvalid && (
                    <FieldError>请输入 {range} 之间的整数金额。</FieldError>
                  )}
                </div>
              </div>
            </div>
            {feeHint && (
              <FieldDescription
                aria-live="polite"
                className={
                  feeHint.waived
                    ? "text-xs text-success-text tabular-nums"
                    : "text-xs tabular-nums"
                }
              >
                {feeHint.text}
              </FieldDescription>
            )}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={!valid}
            >
              去支付
              <span className="font-normal tabular-nums opacity-70">
                {valid ? `（到账 ${credited}）` : "（请输入有效金额）"}
              </span>
            </Button>
          </Field>
        </form>
      ) : (
        <p className="text-muted-foreground">
          当前 Stripe 最低充值额度超过单笔上限，暂时无法在线充值。
        </p>
      )}

      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!checkout.isPending) setOpen(next)
        }}
      >
        <DialogContent
          className="sm:max-w-md"
          showCloseButton={!checkout.isPending}
        >
          <DialogHeader>
            <DialogTitle>确认支付</DialogTitle>
            <DialogDescription className="sr-only">
              将跳转到 Stripe 收银台完成支付。
            </DialogDescription>
          </DialogHeader>

          {/* Receipt: the credited balance up top, line items below. */}
          <div className="rounded-2xl bg-(--control-bg) p-5">
            <div className="flex flex-col items-center gap-1.5 pb-4 text-center">
              <span className="text-xs text-muted-foreground">到账额度</span>
              <span
                key={credited}
                className="swap-value text-3xl leading-none font-semibold tracking-tight tabular-nums"
              >
                {credited}
              </span>
            </div>
            <dl
              aria-live="polite"
              className="flex flex-col gap-3 border-t border-divider pt-4"
            >
              <ReceiptRow label="充值金额" pending={quote.isPending}>
                {quoted && `${money(listPrice, quoted.currency)} (${topUp})`}
              </ReceiptRow>
              {discounted && (
                <ReceiptRow
                  label={`${tierLabel(tier)} 折扣（${rebateText(tier)}）`}
                  pending={quote.isPending}
                >
                  {quoted && vip && (
                    <span className="text-success-text">
                      −{money(vip.discount, quoted.currency)}
                    </span>
                  )}
                </ReceiptRow>
              )}
              <ReceiptRow label="小额服务费" pending={quote.isPending}>
                {quoted &&
                  (quoted.serviceFee > 0 ? (
                    money(quoted.serviceFee, quoted.currency)
                  ) : (
                    <span className="text-success-text">免收</span>
                  ))}
              </ReceiptRow>
              <div className="my-0.5 border-t border-dashed border-border-strong" />
              <ReceiptRow label="应付金额" pending={quote.isPending} emphasis>
                {quoted && money(quoted.total, quoted.currency)}
              </ReceiptRow>
            </dl>
            {rate && (
              <p className="mt-4 border-t border-divider pt-3 text-center text-xs text-muted-foreground tabular-nums">
                {`以${currencyName(currency)}支付 · ${rate}`}
              </p>
            )}
          </div>

          {(quote.error ?? checkout.error) && (
            <FieldError role="alert">
              {errorMessage(quote.error ?? checkout.error)}
            </FieldError>
          )}
          <FieldDescription className="text-center text-xs">
            {checkoutLink
              ? "支付完成后回到此页，可在账单的“Stripe 订单”中查看到账状态。"
              : "应付金额即 Stripe 收银台的实际扣款。"}
          </FieldDescription>

          {checkoutLink ? (
            <Button
              size="lg"
              className="w-full"
              nativeButton={false}
              render={
                <a
                  href={checkoutLink}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              }
              onClick={() => {
                setPaying(true)
                setOpen(false)
              }}
            >
              打开 Stripe 收银台 <ExternalLinkIcon data-icon="inline-end" />
            </Button>
          ) : quote.isError ? (
            <Button
              size="lg"
              className="w-full"
              onClick={() => quote.mutate(amount)}
            >
              重新获取报价
            </Button>
          ) : (
            <Button
              size="lg"
              className="w-full tabular-nums"
              disabled={!quote.isSuccess || checkout.isPending}
              onClick={() => checkout.mutate(amount)}
            >
              {checkout.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <LockIcon data-icon="inline-start" />
              )}
              {checkout.isPending
                ? "正在创建订单…"
                : quoted
                  ? `支付 ${money(quoted.total, quoted.currency)}`
                  : "确认支付"}
            </Button>
          )}
        </DialogContent>
      </Dialog>
    </section>
  )
}

/**
 * Equal-width segmented control; a single pill slides under the selected
 * option instead of each option lighting up on its own.
 */
function SegmentedAmounts({
  options,
  value,
  onChange,
}: {
  options: string[]
  value: string
  onChange: (value: string) => void
}) {
  const index = options.indexOf(value)

  return (
    <ToggleGroup
      aria-label="充值金额"
      variant="outline"
      className="relative grid w-full rounded-lg data-[variant=outline]:gap-0"
      style={{
        gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))`,
      }}
      value={[value]}
      onValueChange={(next) => {
        // Clicking the selected option again keeps it selected.
        if (next[0] !== undefined) onChange(next[0])
      }}
    >
      <span
        aria-hidden
        className="segment-pill pointer-events-none absolute inset-y-1 left-1 rounded-sm bg-popover shadow-[0_2px_6px_rgba(0,0,0,0.08),0_1px_1px_rgba(0,0,0,0.04)] dark:bg-[color-mix(in_oklab,var(--control-bg),white_10%)] dark:shadow-none"
        style={{
          width: `calc((100% - 8px) / ${options.length})`,
          translate: `${Math.max(index, 0) * 100}% 0`,
          opacity: index < 0 ? 0 : 1,
        }}
      />
      {options.map((option) => (
        <ToggleGroupItem
          key={option}
          value={option}
          className="relative z-10 w-full tabular-nums data-pressed:animate-none data-pressed:bg-transparent"
        >
          {option === OTHER ? "其他金额" : option}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

/** One line of the receipt; its figure waits on the backend quote. */
function ReceiptRow({
  label,
  pending,
  emphasis = false,
  children,
}: {
  label: string
  pending: boolean
  emphasis?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className={emphasis ? "font-medium" : "text-muted-foreground"}>
        {label}
      </dt>
      <dd className={emphasis ? "text-base font-semibold" : "font-medium"}>
        {pending ? (
          <Skeleton className={emphasis ? "h-6 w-24" : "h-5 w-16"} />
        ) : children ? (
          <span className="swap-value tabular-nums">{children}</span>
        ) : (
          "—"
        )}
      </dd>
    </div>
  )
}
