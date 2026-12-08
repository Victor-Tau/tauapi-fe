import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

// Edited after generation: borderless tinted surface (R18), danger tint.
const alertVariants = cva(
  [
    "group/alert relative grid w-full gap-0.5 rounded-2xl px-4 py-3.5 text-left text-sm has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-24 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-3 *:[svg]:row-span-2 *:[svg]:text-current",
    // Beside a title the icon is twice the size, centred on the title and the
    // line under it, and drawn with a thinner stroke so it weighs the same as
    // the text. It stays at the top when the description runs longer.
    "has-data-[slot=alert-title]:*:[svg]:translate-y-[7px] has-data-[slot=alert-title]:*:[svg]:[stroke-width:1.5] has-data-[slot=alert-title]:*:[svg:not([class*='size-'])]:size-8",
    // Beside a description alone it is a mark the size of the text.
    "not-has-data-[slot=alert-title]:*:[svg]:translate-y-0.5 not-has-data-[slot=alert-title]:*:[svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default: "bg-(--control-bg) text-card-foreground *:[svg]:text-muted-foreground",
        destructive:
          "bg-destructive/8 text-destructive *:data-[slot=alert-description]:text-destructive/85 *:[svg]:text-current",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      role="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "text-base font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-sm text-balance text-muted-foreground md:text-pretty [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4",
        className
      )}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn("absolute top-1/2 right-3 -translate-y-1/2", className)}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
