/** A short horizontal shake on the field around each control that needs attention. */
export function shakeFields(controlIds: readonly string[]) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
  for (const id of controlIds) {
    document
      .getElementById(id)
      ?.closest<HTMLElement>("[data-slot=field]")
      ?.animate(
        [
          { transform: "translateX(0)" },
          { transform: "translateX(-6px)" },
          { transform: "translateX(5px)" },
          { transform: "translateX(-3px)" },
          { transform: "translateX(2px)" },
          { transform: "translateX(0)" },
        ],
        { duration: 400, easing: "ease-out" }
      )
  }
}
