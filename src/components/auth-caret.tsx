import { useEffect, useRef } from "react"

/** Input types that expose `selectionStart` (email and number do not). */
const TEXT_TYPES = new Set(["text", "password", "search", "tel", "url"])
// Touch devices keep the system caret: it comes with handles, a magnifier and
// (on phones) a briefly visible last password character this cannot follow.
const FINE_POINTER = "(hover: hover) and (pointer: fine)"
const WIDTH = 3
/** How long the caret stays solid after it moves, before it blinks again. */
const STEADY_MS = 500
/** Font properties that decide how wide the text is. */
const FONT_PROPS = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "fontStretch",
  "fontKerning",
  "fontFeatureSettings",
  "fontVariationSettings",
  "fontVariantNumeric",
  "letterSpacing",
  "wordSpacing",
  "textTransform",
  "textRendering",
] as const

interface Box {
  left: number
  top: number
  width: number
  height: number
  align: string
}

/** Content box of an input, relative to its border box. */
function contentBox(input: HTMLInputElement, style: CSSStyleDeclaration): Box {
  const px = (value: string) => Number.parseFloat(value) || 0
  const left = px(style.paddingLeft)
  const top = px(style.paddingTop)
  return {
    left: px(style.borderLeftWidth) + left,
    top: px(style.borderTopWidth) + top,
    width: input.clientWidth - left - px(style.paddingRight),
    height: input.clientHeight - top - px(style.paddingBottom),
    align: style.textAlign,
  }
}

/**
 * A thick caret for the text inputs of the page it is placed in (its parent
 * element). The focused input's own caret is hidden and this one is drawn
 * over it: it pops in on focus, glides as the text changes, stays solid while
 * moving and blinks when idle (`auth-caret`, styles/motion.css).
 *
 * The caret position is not exposed by inputs, so the text before the caret
 * is copied into a hidden span with the input's font and measured. A password
 * is copied as placeholder characters under the same masking, never as text
 * while it is hidden.
 *
 * Inputs it cannot follow (touch devices, `type="email"`) keep their own
 * caret.
 */
export function AuthCaret() {
  const anchorRef = useRef<HTMLDivElement>(null)
  const slideRef = useRef<HTMLSpanElement>(null)
  const headRef = useRef<HTMLSpanElement>(null)
  const tailRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const anchor = anchorRef.current
    const slide = slideRef.current
    const head = headRef.current
    const tail = tailRef.current
    const root = anchor?.parentElement
    const mirror = head?.parentElement
    if (!anchor || !slide || !head || !tail || !root || !mirror) return
    if (!window.matchMedia(FINE_POINTER).matches) return

    let input: HTMLInputElement | null = null
    let box: Box | null = null
    /** Live computed style of `input`, and the font size last measured. */
    let style: CSSStyleDeclaration | null = null
    let fontSize = ""
    let frame = 0
    let shown = false
    let painted = ""
    let steadyUntil = 0

    function measure(target: HTMLInputElement) {
      style = getComputedStyle(target)
      fontSize = style.fontSize
      box = contentBox(target, style)
      for (const prop of FONT_PROPS) mirror!.style[prop] = style[prop]
      // A little taller than the text (20px beside 16px characters), unless
      // the input names a height: hidden passwords use a larger font.
      const height =
        Number.parseFloat(style.getPropertyValue("--auth-caret-height")) ||
        Math.round((Number.parseFloat(fontSize) || 16) * 1.25)
      anchor!.style.setProperty("--caret-height", `${height}px`)
    }

    function hide() {
      shown = false
      painted = ""
      delete anchor!.dataset.shown
    }

    function release() {
      cancelAnimationFrame(frame)
      frame = 0
      if (input) input.style.caretColor = ""
      input = null
      style = null
      head!.textContent = tail!.textContent = ""
      hide()
    }

    function adopt(target: EventTarget | null) {
      if (target === input) return
      release()
      if (
        !(target instanceof HTMLInputElement) ||
        !TEXT_TYPES.has(target.type) ||
        target.readOnly ||
        !root!.contains(target)
      )
        return
      input = target
      input.style.caretColor = "transparent"
      measure(input)
      frame = requestAnimationFrame(tick)
    }

    /** Sets the mirror's text only when it changed, so layout stays clean. */
    function write(span: HTMLSpanElement, text: string) {
      if (span.textContent !== text) span.textContent = text
    }

    function tick(now: number) {
      if (!input || !box) return
      if (document.activeElement !== input || input.disabled) {
        release()
        return
      }
      frame = requestAnimationFrame(tick)

      if (steadyUntil && now > steadyUntil) {
        steadyUntil = 0
        delete anchor!.dataset.steady
      }

      const at = input.selectionStart
      if (at === null || at !== input.selectionEnd || !document.hasFocus()) {
        if (shown) hide()
        return
      }

      const masked = input.type === "password"
      const value = input.value
      // Showing, hiding or starting a password changes its font size.
      if (style && style.fontSize !== fontSize) measure(input)
      mirror!.dataset.masked = String(masked)
      write(head!, masked ? "x".repeat(at) : value.slice(0, at))
      write(tail!, masked ? "x".repeat(value.length - at) : value.slice(at))

      const headWidth = head!.getBoundingClientRect().width
      const slack = Math.max(
        0,
        box.width - mirror!.getBoundingClientRect().width
      )
      const origin =
        box.align === "center"
          ? slack / 2
          : box.align === "right" || box.align === "end"
            ? slack
            : 0
      // An empty centred field (a code slot) centres the caret itself.
      const nudge = box.align === "center" && !value ? WIDTH / 2 : 0
      const x = origin + headWidth - input.scrollLeft - nudge
      // Scrolled out of the field: nothing to draw.
      if (x < -1 || x > box.width + 1) {
        if (shown) hide()
        return
      }

      const rect = input.getBoundingClientRect()
      // Grows to the right of the insertion point, like a widened system
      // caret, so it never covers the character just typed.
      const left = Math.round(Math.min(Math.max(x, 0), box.width - WIDTH))
      const originX = Math.round(rect.left + box.left)
      const centerY = Math.round(rect.top + box.top + box.height / 2)
      const state = `${originX},${centerY},${left}`
      if (state === painted) return

      // The first frame in a field lands in place; later moves glide.
      if (!shown) slide!.style.transition = "none"
      anchor!.style.transform = `translate(${originX}px, ${centerY}px)`
      slide!.style.transform = `translateX(${left}px)`
      if (!shown) {
        void slide!.offsetWidth
        slide!.style.transition = ""
        shown = true
        anchor!.dataset.shown = ""
      }
      painted = state
      anchor!.dataset.steady = ""
      steadyUntil = now + STEADY_MS
    }

    const focusIn = (event: FocusEvent) => adopt(event.target)
    const resize = () => {
      if (input) measure(input)
    }
    document.addEventListener("focusin", focusIn)
    window.addEventListener("resize", resize)
    adopt(document.activeElement)
    return () => {
      document.removeEventListener("focusin", focusIn)
      window.removeEventListener("resize", resize)
      release()
    }
  }, [])

  return (
    <div ref={anchorRef} aria-hidden="true" className="auth-caret">
      <span ref={slideRef} className="auth-caret-slide">
        <span className="auth-caret-bar" />
      </span>
      <span className="auth-caret-mirror">
        <span ref={headRef} />
        <span ref={tailRef} />
      </span>
    </div>
  )
}
