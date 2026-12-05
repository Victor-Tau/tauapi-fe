import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

// Edited after generation: filled (borderless) variants, spring press
// feedback (.press: 0.98, icon-only sizes 0.95 so a 24–36px target still
// reads as pressed) and a lift on primary hover, matching demo.html.
const buttonVariants = cva(
  "group/button press inline-flex shrink-0 items-center justify-center rounded-lg bg-clip-padding text-sm font-medium whitespace-nowrap outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 aria-invalid:ring-2 aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:-translate-y-px hover:bg-primary-hover active:translate-y-0",
        outline:
          "bg-(--control-bg) text-foreground hover:bg-(--control-hover) aria-expanded:bg-(--control-hover)",
        secondary:
          "bg-(--control-bg) text-secondary-foreground hover:bg-(--control-hover) aria-expanded:bg-(--control-hover)",
        ghost:
          "text-foreground hover:bg-nav-hover aria-expanded:bg-nav-hover",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/16 focus-visible:ring-destructive/50",
        link: "text-link underline-offset-4 hover:text-link-hover hover:underline",
      },
      size: {
        default:
          "h-9 gap-1.5 px-3.5 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-6 gap-1 rounded-sm px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 rounded-md px-3 has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-11 gap-2 rounded-xl px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: "size-9 [--press-scale:0.95]",
        "icon-xs":
          "size-6 rounded-sm [--press-scale:0.95] [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8 rounded-md [--press-scale:0.95]",
        "icon-lg": "size-11 rounded-xl [--press-scale:0.95]",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
