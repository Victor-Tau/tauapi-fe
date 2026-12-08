import { useState, type FormEvent } from "react"
import { flushSync } from "react-dom"
import { ArrowLeftIcon, MailCheckIcon } from "lucide-react"
import { Link } from "react-router"
import { toast } from "sonner"

import { sendPasswordReset } from "@/api/account"
import { ApiError, errorMessage } from "@/api/errors"
import {
  AUTH_ARROW_BACK,
  AUTH_BUTTON,
  AUTH_INPUT,
  AUTH_LABEL,
  AUTH_LINK,
  AuthShell,
} from "@/components/auth-shell"
import { AuthTurnstile } from "@/components/auth-turnstile"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PendingLabel } from "@/components/pending-label"
import {
  isChallengeCancelled,
  useAuthTurnstile,
} from "@/hooks/use-auth-turnstile"
import { shakeFields } from "./shake-fields"

const EMAIL_ID = "forgot-email"
const EMAIL_PATTERN = /^\S+@\S+\.\S+$/

function emailError(value: string) {
  if (!value) return "请输入邮箱"
  return EMAIL_PATTERN.test(value) ? undefined : "邮箱格式不正确"
}

/**
 * The address is all this request sends, so "Invalid parameters" is the
 * server refusing its format (its check is stricter than the one above).
 */
function serverEmailError(error: unknown) {
  return error instanceof ApiError && error.key === "Invalid parameters"
    ? "邮箱格式不正确"
    : undefined
}

export default function ForgotPasswordPage() {
  const turnstile = useAuthTurnstile()
  const [email, setEmail] = useState("")
  const [typing, setTyping] = useState(false)
  const [pending, setPending] = useState(false)
  const [sentTo, setSentTo] = useState("")
  // Under the field; failures that are not about the address go to a toast.
  const [error, setError] = useState<string>()

  /** Marks the field red, shakes it and gives it the focus. */
  function flag(message: string) {
    setError(message)
    document.getElementById(EMAIL_ID)?.focus()
    shakeFields([EMAIL_ID])
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !turnstile.ready) return
    const value = email.trim()
    const invalid = emailError(value)
    if (invalid) {
      flag(invalid)
      return
    }
    setError(undefined)
    setPending(true)
    let rejected: string | undefined
    try {
      await turnstile.withToken((token) => sendPasswordReset(value, token))
      setSentTo(value)
    } catch (cause) {
      if (!isChallengeCancelled(cause)) {
        rejected = serverEmailError(cause)
        if (!rejected) toast.error(errorMessage(cause))
      }
    } finally {
      // Rendered at once: a disabled input cannot take the focus given below.
      flushSync(() => setPending(false))
    }
    if (rejected) flag(rejected)
  }

  return (
    <AuthShell
      title="忘记密码"
      description="输入账号绑定的邮箱，我们会发送重置链接"
      mascots={{ isTyping: typing }}
      footer={
        <>
          想起密码了？{" "}
          <Link to="/login" viewTransition className={AUTH_LINK}>
            返回登录
          </Link>
        </>
      }
    >
      {sentTo ? (
        <div className="flex flex-col gap-8">
          <Alert>
            <MailCheckIcon />
            <AlertTitle>请查收邮件</AlertTitle>
            <AlertDescription>
              如果 {sentTo}{" "}
              绑定了账号，重置链接已发送到该邮箱。链接有时效，请尽快打开。
            </AlertDescription>
          </Alert>
          <Button
            variant="secondary"
            size="lg"
            className={AUTH_BUTTON}
            render={<Link to="/login" viewTransition />}
          >
            <ArrowLeftIcon
              data-icon="inline-start"
              className={AUTH_ARROW_BACK}
            />
            返回登录
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <FieldGroup className="gap-8">
            <Field data-invalid={!!error || undefined}>
              <FieldLabel className={AUTH_LABEL} htmlFor={EMAIL_ID}>
                邮箱
              </FieldLabel>
              <Input
                id={EMAIL_ID}
                className={AUTH_INPUT}
                // Not type="email": see the same field on the register page.
                type="text"
                inputMode="email"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="email"
                placeholder="输入你的邮箱"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setError(undefined)
                }}
                onFocus={() => setTyping(true)}
                onBlur={() => {
                  setTyping(false)
                  // Checked once focus leaves; an untouched field stays quiet.
                  const value = email.trim()
                  if (value) setError(emailError(value))
                }}
                disabled={pending}
                autoFocus
                aria-invalid={!!error || undefined}
                aria-describedby={error ? "forgot-email-error" : undefined}
              />
              {error && (
                <FieldError id="forgot-email-error" className="text-xs">
                  {error}
                </FieldError>
              )}
            </Field>
            <AuthTurnstile check={turnstile} />
            <Field className="pt-2">
              <Button
                type="submit"
                size="lg"
                className={AUTH_BUTTON}
                disabled={pending || !turnstile.ready}
              >
                <PendingLabel pending={pending} busy="正在发送…">
                  发送重置链接
                </PendingLabel>
              </Button>
            </Field>
          </FieldGroup>
        </form>
      )}
    </AuthShell>
  )
}
