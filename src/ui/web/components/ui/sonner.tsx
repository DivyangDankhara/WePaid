"use client"

import { useTheme } from "next-themes"
import { Toaster as Sonner, type ToasterProps } from "sonner"
import { CircleCheckIcon, InfoIcon, TriangleAlertIcon, OctagonXIcon, Loader2Icon } from "lucide-react"

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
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
          "--border-radius": "var(--radius)",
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
      mobileOffset={{
        top: "calc(var(--safe-top) + 16px)",
        right: "calc(var(--safe-right) + 16px)",
        bottom: "calc(var(--safe-bottom) + 16px)",
        left: "calc(var(--safe-left) + 16px)",
      }}
      {...props}
    />
  )
}

export { Toaster }
