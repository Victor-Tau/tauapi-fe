/**
 * The full-screen loading sweep: a faint band of light crossing the page
 * (`.sweep-screen`, styles/motion.css). The element sits in index.html, so
 * it runs from the first paint, before any script has loaded, and keeps one
 * continuous motion while the app takes over.
 *
 * It shows while anything holds it: index.html ships with `data-sweep` set
 * (the boot hold), and each loading screen holds it while mounted.
 */
let holds = 1
let booting = true

function sync() {
  document.documentElement.toggleAttribute("data-sweep", holds > 0)
}

/** Keeps the sweep on screen until the returned function is called. */
export function holdSweep(): () => void {
  holds++
  sync()
  let held = true
  return () => {
    if (!held) return
    held = false
    holds--
    sync()
  }
}

/** The app has rendered: from here only loading screens keep the sweep. */
export function endBootSweep(): void {
  if (!booting) return
  booting = false
  holds--
  sync()
}
