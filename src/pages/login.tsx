import { useState, type FormEvent } from "react"
import { flushSync } from "react-dom"
import { Link } from "react-router"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CircleAlertIcon,
  RotateCwIcon,
} from "lucide-react"

import { ApiError, errorMessage } from "@/api/errors"
import { securityErrorMessage } from "@/api/security"
import {
  AUTH_ARROW,
  AUTH_ARROW_BACK,
  AUTH_BUTTON,
  AUTH_INPUT,
  AUTH_LABEL,
  AUTH_LINK,
  AUTH_PUNCT_END,
  AuthShell,
} from "@/components/auth-shell"
import { AuthTurnstile } from "@/components/auth-turnstile"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { PendingLabel } from "@/components/pending-label"
import { useAuth } from "@/hooks/use-auth"
import {
  isChallengeCancelled,
  useAuthTurnstile,
} from "@/hooks/use-auth-turnstile"
import { PasswordInput } from "./auth/password-input"
import { shakeFields } from "./auth/shake-fields"

/** Form order: the first invalid one takes focus. */
const FIELDS = {
  username: "username",
  password: "password",
  code: "login-2fa",
} as const
type FieldKey = keyof typeof FIELDS
/** Text under the field, or `true` when the card under the form says why. */
type FieldErrors = Partial<Record<FieldKey, string | true>>

/** The server names no field: either part of the sign-in may be the wrong one. */
function credentialsRejected(error: unknown) {
  return (
    error instanceof ApiError &&
    /username or password is incorrect/i.test(error.key ?? "")
  )
}

export default function LoginPage() {
  const auth = useAuth()
  const turnstile = useAuthTurnstile()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [typing, setTyping] = useState(false)
  const [passwordFocused, setPasswordFocused] = useState(false)
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState("")
  // Fields left empty on submit, or rejected by the server; what the server
  // said goes to `formError`.
  const [errors, setErrors] = useState<FieldErrors>({})
  // Set when the server asks for an authenticator code after the password.
  const [challenge, setChallenge] = useState<string | null>(null)
  const [code, setCode] = useState("")

  const restoring = auth.status === "loading"
  // Signed in: the form stays busy while it leaves under the progress screen
  // (the guest guard keeps this page until the destination is ready).
  const busy = pending || auth.status === "authenticated"
  const restoreFailed = auth.status === "error"
  const shownError =
    formError || (restoreFailed && auth.error ? errorMessage(auth.error) : "")

  /**
   * Marks the fields red, shakes them and focuses one (the first, unless
   * named); false if there is none.
   */
  function flag(next: FieldErrors, focus?: FieldKey) {
    setErrors(next)
    const keys = (Object.keys(FIELDS) as FieldKey[]).filter((k) => next[k])
    if (keys.length === 0) return false
    document.getElementById(FIELDS[focus ?? keys[0]])?.focus()
    shakeFields(keys.map((key) => FIELDS[key]))
    return true
  }

  function edit(key: FieldKey, set: (value: string) => void) {
    return (event: { target: { value: string } }) => {
      set(event.target.value)
      // A rejected sign-in marks its fields together, and they clear together.
      if (errors[key]) {
        setErrors((e) => (e[key] === true ? {} : { ...e, [key]: undefined }))
      }
    }
  }

  const errorText = (key: FieldKey) =>
    typeof errors[key] === "string" ? errors[key] : undefined

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || restoring || !turnstile.ready) return
    setFormError("")
    const empty = flag({
      username: username.trim() ? undefined : "请输入用户名或邮箱",
      password: password ? undefined : "请输入密码",
    })
    if (empty) return
    setPending(true)
    let sent = false
    let rejected = false
    try {
      // The human check opens here; the sign-in goes out once it has passed.
      // On success the guest guard redirects to the validated `next` path.
      const result = await turnstile.withToken((turnstileToken) => {
        sent = true
        return auth.login({ username: username.trim(), password, turnstileToken })
      })
      if (result.kind === "challenge") {
        setChallenge(result.flowToken)
        setCode("")
      }
    } catch (error) {
      if (!isChallengeCancelled(error)) {
        setFormError(errorMessage(error))
        rejected = credentialsRejected(error)
      }
    } finally {
      // A password that was sent is not kept; a cancelled check sent nothing.
      if (sent) setPassword("")
      // Rendered at once: a disabled input cannot take the focus given below.
      flushSync(() => setPending(false))
    }
    // The password was emptied, so that is where typing resumes.
    if (rejected) flag({ username: true, password: true }, "password")
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !challenge) return
    setFormError("")
    if (flag({ code: code.trim() ? undefined : "请输入验证码" })) return
    setPending(true)
    let rejected = false
    try {
      await auth.verifyLogin(challenge, code)
    } catch (error) {
      setFormError(securityErrorMessage(error))
      // An expired or consumed flow can only be restarted with the password.
      if (error instanceof ApiError && error.code === "AUTH_FLOW_INVALID") {
        setChallenge(null)
      } else if (error instanceof ApiError && error.code !== "AUTH_CHANGED") {
        // The code is all this step sends: a refusal that is not a failure
        // to reach the server (or a rate limit) is a refusal of the code.
        rejected = !error.retriable
      }
    } finally {
      setCode("")
      // Rendered at once: a disabled input cannot take the focus given below.
      flushSync(() => setPending(false))
    }
    if (rejected) flag({ code: true })
  }

  function backToPassword() {
    setChallenge(null)
    setCode("")
    setFormError("")
    setErrors({})
  }

  async function retryRestore() {
    setFormError("")
    try {
      await auth.restore()
    } catch (error) {
      setFormError(errorMessage(error))
    }
  }

  return (
    <AuthShell
      title={
        <span className="whitespace-nowrap">
          欢迎回来<span className={AUTH_PUNCT_END}>！</span>
        </span>
      }
      mascots={{
        isTyping: typing,
        isPasswordActive: passwordFocused || password.length > 0,
      }}
      footer={
        <>
          还没有账号？{" "}
          <Link to="/register" viewTransition className={AUTH_LINK}>
            注册
          </Link>
        </>
      }
    >
      {challenge ? (
        <form onSubmit={submitCode} noValidate>
          <FieldGroup className="gap-8">
            <Field data-invalid={!!errors.code || undefined}>
              <FieldLabel className={AUTH_LABEL} htmlFor="login-2fa">
                两步验证码
              </FieldLabel>
              <Input
                id="login-2fa"
                className={AUTH_INPUT}
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="身份验证器中的 6 位数字或备用码"
                value={code}
                onChange={edit("code", setCode)}
                disabled={busy}
                autoFocus
                aria-invalid={!!errors.code || undefined}
                aria-describedby={
                  errorText("code") ? "login-2fa-error" : "login-2fa-hint"
                }
              />
              {errorText("code") ? (
                <FieldError id="login-2fa-error" className="text-xs">
                  {errorText("code")}
                </FieldError>
              ) : (
                <FieldDescription id="login-2fa-hint">
                  该账户已启用两步验证，请输入身份验证器 App 中的验证码。
                </FieldDescription>
              )}
            </Field>
            {formError && (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>验证失败</AlertTitle>
                <AlertDescription>{formError}</AlertDescription>
              </Alert>
            )}
            <Field className="gap-3 pt-2">
              <Button
                type="submit"
                size="lg"
                className={AUTH_BUTTON}
                disabled={busy}
              >
                <PendingLabel pending={busy} busy="正在验证…">
                  验证并登录
                </PendingLabel>
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="lg"
                className={AUTH_BUTTON}
                disabled={busy}
                onClick={backToPassword}
              >
                <ArrowLeftIcon
                  data-icon="inline-start"
                  className={AUTH_ARROW_BACK}
                />
                返回密码登录
              </Button>
            </Field>
          </FieldGroup>
        </form>
      ) : (
        <form onSubmit={submit} noValidate>
          <FieldGroup className="gap-8">
            <Field data-invalid={!!errors.username || undefined}>
              <FieldLabel className={AUTH_LABEL} htmlFor="username">
                用户名
              </FieldLabel>
              <Input
                id="username"
                className={AUTH_INPUT}
                name="username"
                autoComplete="username"
                placeholder="输入用户名或邮箱"
                value={username}
                onChange={edit("username", setUsername)}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                disabled={busy}
                required
                aria-invalid={!!errors.username || undefined}
                aria-describedby={
                  errorText("username") ? "username-error" : undefined
                }
              />
              {errorText("username") && (
                <FieldError id="username-error" className="text-xs">
                  {errorText("username")}
                </FieldError>
              )}
            </Field>
            {/* The link follows the field in the markup (Tab goes from the
                password to it) and is drawn at the end of the label's row. */}
            <Field
              data-invalid={!!errors.password || undefined}
              className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 *:data-[slot=field-error]:col-span-2 *:data-[slot=input-group]:col-span-2"
            >
              <FieldLabel className={AUTH_LABEL} htmlFor="password">
                密码
              </FieldLabel>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="current-password"
                placeholder="输入你的密码"
                value={password}
                onChange={edit("password", setPassword)}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                disabled={busy}
                required
                aria-invalid={!!errors.password || undefined}
                aria-describedby={
                  errorText("password") ? "password-error" : undefined
                }
              />
              <Link
                to="/forgot-password"
                viewTransition
                className="relative col-start-2 row-start-1 text-sm whitespace-nowrap text-muted-foreground underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-2 hover:text-foreground hover:underline"
              >
                忘记密码<span className={AUTH_PUNCT_END}>？</span>
              </Link>
              {errorText("password") && (
                <FieldError id="password-error" className="text-xs">
                  {errorText("password")}
                </FieldError>
              )}
            </Field>
            <AuthTurnstile check={turnstile} />
            {shownError && (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>
                  {restoreFailed && !formError ? "连接失败" : "无法登录"}
                </AlertTitle>
                <AlertDescription className="flex flex-col items-start gap-2">
                  <span>{shownError}</span>
                  {restoreFailed && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => void retryRestore()}
                    >
                      <RotateCwIcon data-icon="inline-start" />
                      重试
                    </Button>
                  )}
                </AlertDescription>
              </Alert>
            )}
            <Field className="pt-2">
              <Button
                type="submit"
                size="lg"
                className={AUTH_BUTTON}
                disabled={busy || restoring || !turnstile.ready}
              >
                <PendingLabel
                  pending={busy || restoring}
                  busy={busy ? "正在登录…" : "正在恢复会话…"}
                >
                  登录控制台
                  <ArrowRightIcon
                    data-icon="inline-end"
                    className={AUTH_ARROW}
                  />
                </PendingLabel>
              </Button>
            </Field>
          </FieldGroup>
        </form>
      )}
    </AuthShell>
  )
}
