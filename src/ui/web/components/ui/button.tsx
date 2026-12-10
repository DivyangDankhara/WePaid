import { cloneElement, isValidElement, type ReactElement } from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"

// Touch (phones and coarse pointers): text buttons grow to 44px via min-height, so a consumer's own
// taller height still wins; icon buttons keep their size and get an invisible 44px-tall hit area
// (only 2px wider each side, so neighbours in a gap-1 row never steal each other's taps).
const iconHitArea =
  "relative touch:after:absolute touch:after:-inset-x-0.5 touch:after:inset-y-[min(0px,calc((100%-2.75rem)/2))]"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all select-none active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        // Disabled: an empty outline with muted text, not a faded fill that reads as a broken button.
        default: "bg-primary text-primary-foreground hover:bg-primary/80 disabled:border-input disabled:bg-transparent disabled:text-muted-foreground disabled:opacity-100",
        outline:
          // The --input border (3:1), like the inputs beside them.
          "border-input bg-background hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:bg-input/12 dark:hover:bg-input/20",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          // Hover shows as a border, not a darker tint: text on a /20 tint drops below 4.5:1 in light mode.
          "bg-destructive/10 text-destructive hover:border-destructive/60 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:hover:border-transparent",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 touch:min-h-11 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "relative h-6 gap-1 touch:after:absolute touch:after:inset-x-0 touch:after:inset-y-[min(0px,calc((100%-2.75rem)/2))] rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] touch:min-h-11 in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-2.5 touch:min-h-11 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: cn("size-8", iconHitArea),
        "icon-xs":
          cn("size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3", iconHitArea),
        "icon-sm":
          cn("size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg", iconHitArea),
        "icon-lg": cn("size-9", iconHitArea),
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
  render,
  nativeButton,
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  const classes = cn(buttonVariants({ variant, size, className }))
  // An icon-only button shows its name on hover too (a calendar, a crown and a person-minus side by
  // side say nothing by themselves). An explicit title wins.
  const named = props as { "aria-label"?: string; title?: string }
  if (size?.startsWith("icon") && named["aria-label"] && named.title === undefined) {
    ;(props as { title?: string }).title = named["aria-label"]
  }

  // A <Link>/<a> styled as a button stays a link: keep its native semantics and
  // skip Base UI's button behaviour, which would otherwise warn and stamp role="button".
  if (isValidElement(render) && render.type !== "button" && !nativeButton) {
    const el = render as ReactElement<Record<string, unknown>>
    return cloneElement(el, {
      ...props,
      "data-slot": "button",
      className: cn(classes, el.props.className as string | undefined),
      children: children ?? el.props.children,
    })
  }

  return (
    <ButtonPrimitive
      data-slot="button"
      className={classes}
      render={render}
      nativeButton={nativeButton}
      {...props}
    >
      {children}
    </ButtonPrimitive>
  )
}

export { Button, buttonVariants }
