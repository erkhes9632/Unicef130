"use client";

import {
  CircleCheckIcon,
  InfoIcon,
  TriangleAlertIcon,
  OctagonXIcon,
  Loader2Icon,
} from "lucide-react";
import { useTheme } from "next-themes";
import { Toaster as Sonner, type ToasterProps } from "sonner";

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      // Design v3: ink toasts (foreground background, page-colour text) in both themes.
      style={
        {
          "--normal-bg": "var(--foreground)",
          "--normal-text": "var(--background)",
          "--normal-border": "var(--foreground)",
          "--border-radius": "16px",
          "--success-bg": "var(--foreground)",
          "--success-text": "var(--background)",
          "--success-border": "var(--foreground)",
          "--error-bg": "var(--foreground)",
          "--error-text": "var(--background)",
          "--error-border": "var(--foreground)",
          "--warning-bg": "var(--foreground)",
          "--warning-text": "var(--background)",
          "--warning-border": "var(--foreground)",
          "--info-bg": "var(--foreground)",
          "--info-text": "var(--background)",
          "--info-border": "var(--foreground)",
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: "cn-toast",
        },
      }}
      {...props}
    />
  );
};

export { Toaster };
