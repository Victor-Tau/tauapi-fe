import { useState, type ComponentProps, type FocusEventHandler } from "react"
import { EyeIcon, EyeOffIcon } from "lucide-react"

import {
  AUTH_ADDON_ICON,
  AUTH_GROUP_INPUT,
  AUTH_HIT,
  AUTH_INPUT_GROUP,
} from "@/components/auth-shell"
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group"
import { cn } from "@/lib/utils"

// The two icons share one box. The one leaving shuts like an eyelid (fast);
// the one arriving opens on a spring just after, so a toggle reads as a blink.
const EYE = "absolute inset-0 size-4 transition-[scale,opacity]"
const EYE_SHOWN =
  "opacity-100 delay-75 duration-300 ease-(--ease-spring-pop)"
const EYE_HIDDEN = "scale-y-0 opacity-0 duration-150 ease-(--ease-swift-snappy)"

/** Underlined password field with a show/hide toggle. */
export function PasswordInput({
  onGroupBlur,
  ...props
}: ComponentProps<typeof InputGroupInput> & {
  /** Focus left the input and its toggle button. */
  onGroupBlur?: FocusEventHandler<HTMLDivElement>
}) {
  const [visible, setVisible] = useState(false)
  return (
    <InputGroup
      className={AUTH_INPUT_GROUP}
      onBlur={(event) => {
        // Moving between the input and the eye button is not leaving.
        if (event.currentTarget.contains(event.relatedTarget)) return
        onGroupBlur?.(event)
      }}
    >
      <InputGroupInput
        className={AUTH_GROUP_INPUT}
        type={visible ? "text" : "password"}
        {...props}
      />
      <InputGroupAddon align="inline-end" className={AUTH_ADDON_ICON}>
        <InputGroupButton
          data-slot="password-toggle"
          size="icon-xs"
          // A 28px target needs a deeper press than the default 0.98 to show.
          className={cn(AUTH_HIT, "rounded-full [--press-scale:0.82]")}
          aria-label={visible ? "隐藏密码" : "显示密码"}
          onClick={() => setVisible((value) => !value)}
        >
          <span aria-hidden="true" className="relative inline-flex size-4">
            <EyeIcon className={cn(EYE, visible ? EYE_HIDDEN : EYE_SHOWN)} />
            <EyeOffIcon className={cn(EYE, visible ? EYE_SHOWN : EYE_HIDDEN)} />
          </span>
        </InputGroupButton>
      </InputGroupAddon>
    </InputGroup>
  )
}
