import { useCallback, useEffect, useRef, useState } from "react"
import { CircleCheckIcon, RotateCwIcon, ShieldCheckIcon } from "lucide-react"

import { useTheme } from "@/components/theme-provider"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import type {
  TurnstileChallenge,
  useAuthTurnstile,
} from "@/hooks/use-auth-turnstile"

interface TurnstileApi {
  render(
    element: HTMLElement,
    options: {
      sitekey: string
      size: "compact" | "flexible"
      theme: "light" | "dark"
      language: "zh-CN"
      "response-field": false
      callback: (token: string) => void
      "before-interactive-callback": () => void
      "expired-callback": () => void
      "error-callback": () => boolean
      "timeout-callback": () => void
      "unsupported-callback": () => void
    }
  ): string | undefined
  remove(id: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let scriptLoad: Promise<TurnstileApi> | undefined

/** Fetches Cloudflare's script on first use; the pages never preload it. */
function loadTurnstile() {
  if (scriptLoad) return scriptLoad
  if (window.turnstile) return Promise.resolve(window.turnstile)

  scriptLoad = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script")
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
    script.async = true

    const finish = (api?: TurnstileApi) => {
      window.clearTimeout(timeout)
      script.onload = null
      script.onerror = null
      if (api) {
        resolve(api)
      } else {
        script.remove()
        scriptLoad = undefined
        reject(new Error("Could not load Turnstile"))
      }
    }

    const timeout = window.setTimeout(() => finish(), 15_000)
    script.onload = () => finish(window.turnstile)
    script.onerror = () => finish()
    document.head.append(script)
  })
  return scriptLoad
}

type Phase = "loading" | "running" | "interactive" | "passed" | "error"

const PHASE_TEXT: Record<Phase, string> = {
  loading: "正在连接验证服务…",
  running: "正在确认你不是机器人，通常只需几秒。",
  interactive: "请在下方完成验证。",
  passed: "验证通过，正在继续…",
  error: "验证没有完成，请重试。",
}

/** How long the card shows the passed check before it closes. */
const PASSED_MS = 700

/**
 * After this long in one phase without passing, the card offers a fresh
 * check. Waiting for a click on Cloudflare's checkbox gets longer.
 */
const STALL_MS: Partial<Record<Phase, number>> = {
  loading: 10_000,
  running: 10_000,
  interactive: 30_000,
}

function TurnstileWidget({
  siteKey,
  onPhase,
  onToken,
}: {
  siteKey: string
  onPhase: (phase: Phase) => void
  onToken: (value: string) => void
}) {
  const container = useRef<HTMLDivElement>(null)
  // The card is modal, so the theme cannot change while the widget is up.
  const { theme } = useTheme()

  useEffect(() => {
    const element = container.current
    if (!element) return
    let active = true
    let removeWidget: (() => void) | undefined

    function fail() {
      if (active) onPhase("error")
    }

    loadTurnstile()
      .then((api) => {
        if (!active) return
        onPhase("running")
        const id = api.render(element, {
          sitekey: siteKey,
          size: element.clientWidth < 300 ? "compact" : "flexible",
          theme,
          language: "zh-CN",
          "response-field": false,
          callback: (token) => {
            if (active) onToken(token)
          },
          "before-interactive-callback": () => {
            if (active) onPhase("interactive")
          },
          "expired-callback": fail,
          "error-callback": () => {
            fail()
            return true
          },
          "timeout-callback": fail,
          "unsupported-callback": fail,
        })
        if (id === undefined) {
          fail()
          return
        }
        removeWidget = () => api.remove(id)
      })
      .catch(fail)

    // Unmounting (passed, retried, card closed) unloads Cloudflare's iframe
    // with turnstile.remove — hiding it would leave it running.
    return () => {
      active = false
      removeWidget?.()
    }
  }, [onPhase, onToken, siteKey, theme])

  // Turnstile puts its iframe inline in a shadow root. Without a line height
  // (inherited into it) the line adds a few pixels under the widget.
  return (
    <div
      ref={container}
      className="relative w-full text-[0px] leading-[0] [&_iframe]:max-w-full"
    />
  )
}

/** Content of the check card for one challenge; remounted for the next. */
function ChallengeBody({
  challenge,
  entered,
  onPass,
  onClose,
}: {
  challenge: TurnstileChallenge
  /**
   * The card's entrance has finished. Cloudflare's script and widget only
   * start then: their main-thread work would otherwise stall the animation.
   */
  entered: boolean
  onPass: (token: string) => void
  onClose: () => void
}) {
  const [phase, setPhase] = useState<Phase>("loading")
  const [attempt, setAttempt] = useState(0)
  const [stalled, setStalled] = useState(false)
  const passed = phase === "passed"

  // Once passed, later widget events (an expiry, say) change nothing.
  const changePhase = useCallback((next: Phase) => {
    setPhase((current) => (current === "passed" ? current : next))
    setStalled(false)
  }, [])
  const pass = useCallback(
    (token: string) => {
      setPhase("passed")
      onPass(token)
    },
    [onPass]
  )

  function retry() {
    setPhase("loading")
    setStalled(false)
    setAttempt((previous) => previous + 1)
  }

  // The request is already on its way; the card stays for the check mark.
  useEffect(() => {
    if (!passed) return
    const id = window.setTimeout(onClose, PASSED_MS)
    return () => window.clearTimeout(id)
  }, [passed, onClose])

  // A phase that drags on (the widget hung, or never answered) offers a retry.
  const stallMs = STALL_MS[phase]
  useEffect(() => {
    if (!entered || stallMs === undefined) return
    const id = window.setTimeout(() => setStalled(true), stallMs)
    return () => window.clearTimeout(id)
  }, [entered, stallMs, phase, attempt])

  const hint =
    phase === "error"
      ? "验证未完成，可尝试重新验证"
      : stalled && !passed
        ? "未响应，可尝试重新验证"
        : null
  // The last hint shown, kept while the row collapses after a retry.
  const [shownHint, setShownHint] = useState(hint)
  if (hint !== null && hint !== shownHint) setShownHint(hint)

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <ShieldCheckIcon className="size-[18px]" aria-hidden="true" />
          安全验证
        </DialogTitle>
        <DialogDescription aria-live="polite">
          {PHASE_TEXT[phase]}
        </DialogDescription>
      </DialogHeader>
      {/* One block, so the collapsed hint adds no gap under the widget. */}
      <div className="flex flex-col">
        {/* Reserves the widget's box, so the card does not grow under it: the
            full-width strip, or the compact square where that does not fit
            (Turnstile needs 300px for the strip). */}
        <div className="@container">
          <div className="relative mx-auto min-h-[65px] @max-[299px]:min-h-[140px] @max-[299px]:w-[150px]">
            {passed ? (
              // The widget is gone (removed with its iframe); the mark stays.
              <div className="absolute inset-0 flex items-center justify-center gap-2 rounded-md bg-row-alt font-medium">
                <CircleCheckIcon
                  className="turnstile-passed size-5 text-success-text"
                  aria-hidden="true"
                />
                验证通过
              </div>
            ) : (
              <>
                {(phase === "loading" || phase === "running") && (
                  <Skeleton className="turnstile-skeleton absolute inset-0" />
                )}
                {entered && (
                  <TurnstileWidget
                    key={attempt}
                    siteKey={challenge.siteKey}
                    onPhase={changePhase}
                    onToken={pass}
                  />
                )}
              </>
            )}
          </div>
        </div>
        {/* Collapsed to nothing until a retry is offered; then the card
            grows to show it. Keeps its text while it collapses again. */}
        <div
          className="turnstile-hint"
          data-visible={hint !== null}
          aria-hidden={hint === null}
        >
          {/* The negative margin and padding leave room for the focus ring. */}
          <div className="-mx-1 -mb-1 flex items-center justify-between gap-3 px-1 pt-3 pb-1">
            <span role="status" className="text-xs text-muted-foreground">
              {shownHint}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              tabIndex={hint === null ? -1 : undefined}
              disabled={hint === null}
              onClick={retry}
            >
              <RotateCwIcon data-icon="inline-start" />
              重新验证
            </Button>
          </div>
        </div>
      </div>
    </>
  )
}

/**
 * The human check of a signed-out form (`useAuthTurnstile`). It takes no
 * room in the form: when the visitor submits, a card opens over the page,
 * loads Cloudflare's widget, and closes once the check has passed. Before
 * that nothing is requested from Cloudflare.
 *
 * In the form itself it only reports site settings that cannot be used.
 */
export function AuthTurnstile({
  check,
}: {
  check: ReturnType<typeof useAuthTurnstile>
}) {
  const { site, misconfigured, ready, challenge, passChallenge, closeChallenge } =
    check
  const card = useRef<HTMLDivElement>(null)
  // Set once the card's entrance transition has finished (Base UI reports
  // it); the widget waits for it. Cleared as soon as the card starts closing.
  const [entered, setEntered] = useState(false)
  const open = challenge?.open ?? false
  if (!open && entered) setEntered(false)
  // Fallback should the completion event not arrive: the entrance is 240ms.
  useEffect(() => {
    if (!open) return
    const id = window.setTimeout(() => setEntered(true), 400)
    return () => window.clearTimeout(id)
  }, [open])
  return (
    <>
      {!ready && !site.isFetching && (
        <div className="flex flex-col items-start gap-2">
          <p role="alert" className="text-sm text-destructive">
            {misconfigured
              ? "站点的人机验证配置不完整，请联系管理员。"
              : "无法获取站点配置，请重试。"}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void site.refetch()}
          >
            重新获取配置
          </Button>
        </div>
      )}
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (!next) closeChallenge()
        }}
        onOpenChangeComplete={(next) => setEntered(next)}
        // A stray click beside the card must not abandon the sign-in.
        disablePointerDismissal
      >
        <DialogContent
          ref={card}
          // Focus rests on the card, not on the close button: a key still
          // held from submitting the form must not cancel the check.
          initialFocus={card}
          className="turnstile-card gap-4 select-none"
        >
          {challenge && (
            <ChallengeBody
              key={challenge.id}
              challenge={challenge}
              entered={entered}
              onPass={passChallenge}
              onClose={closeChallenge}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
