import { isValidElement } from "react"
import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default:
          "border-blue-300/35 bg-gradient-to-b from-blue-500/75 to-blue-600/82 text-white shadow-[0_8px_22px_-8px_rgba(37,99,235,0.62),inset_0_1px_0_rgba(255,255,255,0.34)] backdrop-blur-md backdrop-saturate-150 hover:border-blue-200/50 hover:from-blue-500/88 hover:to-blue-600/92",
        outline:
          "border-white/[0.18] bg-white/[0.08] text-slate-100 shadow-[0_8px_20px_-10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.24)] backdrop-blur-md backdrop-saturate-150 hover:border-white/[0.28] hover:bg-white/[0.14] hover:text-white aria-expanded:bg-white/[0.14] aria-expanded:text-white",
        secondary:
          "border-white/[0.15] bg-white/[0.10] text-slate-100 shadow-[inset_0_1px_0_rgba(255,255,255,0.22)] backdrop-blur-md backdrop-saturate-150 hover:border-white/[0.24] hover:bg-white/[0.16] hover:text-white aria-expanded:bg-white/[0.16] aria-expanded:text-white",
        ghost:
          "border-transparent bg-transparent hover:border-white/[0.15] hover:bg-white/[0.09] hover:text-white hover:backdrop-blur-md hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] aria-expanded:bg-white/[0.09] aria-expanded:text-white",
        destructive:
          "border-red-400/30 bg-red-500/18 text-red-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-md backdrop-saturate-150 hover:border-red-400/45 hover:bg-red-500/28 hover:text-white focus-visible:border-destructive/40 focus-visible:ring-destructive/20",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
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
  nativeButton,
  render,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      render={render}
      // Native unless render swaps in a non-<button> element (e.g. <Link/>).
      nativeButton={
        nativeButton ??
        (render == null || (isValidElement(render) && render.type === "button"))
      }
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
