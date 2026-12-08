import { useState, type FormEvent } from "react"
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

export default function LoginPage() {
  const auth = useAuth()
  const turnstile = useAuthTurnstile()
  const [username, setUsername] = useState("")
  const [password, setPassword] = useState("")
  const [typing, setTyping] = useState(false)
  const [passwordFocused, setPasswordFocused] = useState(false)
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState("")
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || restoring || !turnstile.ready) return
    if (!username.trim() || !password) {
      setFormError("请输入用户名或邮箱，以及密码。")
      return
    }
    setPending(true)
    setFormError("")
    let sent = false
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
      if (!isChallengeCancelled(error)) setFormError(errorMessage(error))
    } finally {
      // A password that was sent is not kept; a cancelled check sent nothing.
      if (sent) setPassword("")
      setPending(false)
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending || !challenge) return
    if (!code.trim()) {
      setFormError("请输入验证码。")
      return
    }
    setPending(true)
    setFormError("")
    try {
      await auth.verifyLogin(challenge, code)
    } catch (error) {
      setFormError(securityErrorMessage(error))
      // An expired or consumed flow can only be restarted with the password.
      if (error instanceof ApiError && error.code === "AUTH_FLOW_INVALID") {
        setChallenge(null)
      }
    } finally {
      setCode("")
      setPending(false)
    }
  }

  function backToPassword() {
    setChallenge(null)
    setCode("")
    setFormError("")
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
            <Field>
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
                onChange={(event) => setCode(event.target.value)}
                disabled={busy}
                autoFocus
              />
              <FieldDescription>
                该账户已启用两步验证，请输入身份验证器 App 中的验证码。
              </FieldDescription>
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
            <Field>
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
                onChange={(event) => setUsername(event.target.value)}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                disabled={busy}
                required
              />
            </Field>
            {/* The link follows the field in the markup (Tab goes from the
                password to it) and is drawn at the end of the label's row. */}
            <Field className="grid grid-cols-[1fr_auto] items-baseline gap-x-4 *:data-[slot=input-group]:col-span-2">
              <FieldLabel className={AUTH_LABEL} htmlFor="password">
                密码
              </FieldLabel>
              <PasswordInput
                id="password"
                name="password"
                autoComplete="current-password"
                placeholder="输入你的密码"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                onFocus={() => setPasswordFocused(true)}
                onBlur={() => setPasswordFocused(false)}
                disabled={busy}
                required
              />
              <Link
                to="/forgot-password"
                viewTransition
                className="relative col-start-2 row-start-1 text-sm whitespace-nowrap text-muted-foreground underline-offset-4 after:absolute after:-inset-x-1 after:-inset-y-2 hover:text-foreground hover:underline"
              >
                忘记密码<span className={AUTH_PUNCT_END}>？</span>
              </Link>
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
