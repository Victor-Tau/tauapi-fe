import { useRef, useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CircleXIcon, ExternalLinkIcon, TicketIcon } from "lucide-react"
import { toast } from "sonner"

import { errorMessage } from "@/api/errors"
import { redeemCode } from "@/api/wallet"
import { Button } from "@/components/ui/button"
import { Field, FieldError, FieldLabel } from "@/components/ui/field"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import type { SiteStatus } from "@/api/schemas/site"
import { formatQuota } from "@/utils/format"
import { userQueries } from "@/queries/user"
import { walletQueries } from "@/queries/wallet"

/** Redeeming a code into the balance, plus the admin's top-up link. */
export function RedeemSection({
  config,
  topUpLink,
}: {
  config: SiteStatus | undefined
  topUpLink: string | undefined
}) {
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)

  const redeem = useMutation({
    mutationFn: (value: string) => redeemCode(value),
    onMutate: () => setError(null),
    onSuccess: (quota) => {
      setCode("")
      toast.success(`兑换成功，已到账 ${formatQuota(quota, config)}`)
      void queryClient.invalidateQueries({
        queryKey: userQueries.self().queryKey,
      })
      void queryClient.invalidateQueries({
        queryKey: walletQueries.growthAll(),
      })
    },
    // Not retried: a code is single-use and the server rate-limits redeeming.
    onError: (cause) => setError(errorMessage(cause)),
  })

  const trimmed = code.trim()

  function clear() {
    setCode("")
    setError(null)
    inputRef.current?.focus()
  }

  return (
    <section aria-labelledby="redeem-heading" className="flex flex-col gap-3">
      <div className="flex min-h-7 items-center gap-2">
        <h3 id="redeem-heading" className="font-medium">
          额度兑换
        </h3>
        {topUpLink && (
          <Button
            variant="secondary"
            size="xs"
            className="h-7 rounded-full px-2.5 text-muted-foreground hover:text-foreground"
            nativeButton={false}
            render={
              <a href={topUpLink} target="_blank" rel="noopener noreferrer" />
            }
          >
            <ExternalLinkIcon data-icon="inline-start" />
            购买兑换码
          </Button>
        )}
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (trimmed && !redeem.isPending) redeem.mutate(trimmed)
        }}
      >
        <Field data-invalid={error ? true : undefined}>
          {/* The section heading names the form; the label stays for AT. */}
          <FieldLabel htmlFor="redeem-code" className="sr-only">
            兑换码
          </FieldLabel>
          <div className="flex gap-2">
            <InputGroup className="h-10 rounded-lg">
              <InputGroupAddon>
                <TicketIcon />
              </InputGroupAddon>
              <InputGroupInput
                ref={inputRef}
                id="redeem-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value)
                  if (error) setError(null)
                }}
                placeholder="请输入兑换码"
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                aria-invalid={error ? true : undefined}
                disabled={redeem.isPending}
              />
              {code && !redeem.isPending && (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="清除兑换码"
                    className="animate-in text-muted-foreground duration-200 fade-in zoom-in-75 hover:bg-transparent hover:text-foreground"
                    onClick={clear}
                  >
                    <CircleXIcon />
                  </InputGroupButton>
                </InputGroupAddon>
              )}
            </InputGroup>
            <Button
              type="submit"
              className="h-10 rounded-lg px-4"
              disabled={!trimmed || redeem.isPending}
            >
              <TicketIcon data-icon="inline-start" />
              {redeem.isPending ? "兑换中…" : "兑换"}
            </Button>
          </div>
          {error && <FieldError>{error}</FieldError>}
        </Field>
      </form>
    </section>
  )
}
