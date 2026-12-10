"use client"

import { useSyncExternalStore } from "react"
import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

// Desktop toasts go bottom-right, away from the form's first field (the floating Add button is
// hidden on form pages, so that corner is free). Phones keep the given position: their bottom
// edge belongs to the tab bar.
const DESKTOP = "(min-width: 1024px)"
const subscribe = (onChange: () => void) => {
  const mq = window.matchMedia(DESKTOP)
  mq.addEventListener("change", onChange)
  return () => mq.removeEventListener("change", onChange)
}

const Toaster = ({ position, ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()
  const desktop = useSyncExternalStore(subscribe, () => window.matchMedia(DESKTOP).matches, () => false)

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      position={desktop ? "bottom-right" : position}
      className="toaster group"
      icons={{
        success: (
          <CircleCheckIcon className="size-4" />
        ),
        info: (
          <InfoIcon className="size-4" />
        ),
        warning: (
          <TriangleAlertIcon className="size-4" />
        ),
        error: (
          <OctagonXIcon className="size-4" />
        ),
        loading: (
          <Loader2Icon className="size-4 animate-spin" />
        ),
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "calc(var(--radius) * 1.4)", // rounded-xl, like every other layer (cards, dialogs, sheets, menus)
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      // Sonner's default gaps (24px, 16px on phones) plus the safe-area insets, so a top toast
      // never lands under the status bar of an installed PWA.
      offset={{
        top: "calc(var(--safe-top) + 24px)",
        right: "calc(var(--safe-right) + 24px)",
        bottom: "calc(var(--safe-bottom) + 24px)",
        left: "calc(var(--safe-left) + 24px)",
      }}
      // Phones: below the 3.5rem header, so a toast never covers its Back button.
      mobileOffset={{
        top: "calc(var(--safe-top) + 3.5rem + 8px)",
        right: "calc(var(--safe-right) + 16px)",
        bottom: "calc(var(--safe-bottom) + 16px)",
        left: "calc(var(--safe-left) + 16px)",
      }}
      {...props}
    />
  )
}

export { Toaster }
