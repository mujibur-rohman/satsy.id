"use client"

import { usePathname } from "next/navigation"
import {
  createTheme,
  defaultVariantColorsResolver,
  MantineProvider,
  Portal,
  Button,
  ActionIcon,
  Input,
  Paper,
  NavLink,
} from "@mantine/core"
import { DatesProvider } from "@mantine/dates"
import { Notifications } from "@mantine/notifications"
import "dayjs/locale/id"
import { Toaster } from "@/components/ui/sonner"
import { useI18n } from "@/components/locale-provider"

const theme = createTheme({
  primaryColor: "satsy",
  primaryShade: 5,
  fontFamily: "var(--font-plus-jakarta-sans), sans-serif",
  headings: {
    fontFamily: "var(--font-plus-jakarta-sans), sans-serif",
    fontWeight: "650",
  },
  defaultRadius: "md",
  radius: { xs: "6px", sm: "8px", md: "10px", lg: "16px", xl: "24px" },
  colors: {
    satsy: [
      "#fff6ec",
      "#ffeddc",
      "#ffe0c7",
      "#ffc6a3",
      "#ffa36e",
      "#f97a3d",
      "#e8661f",
      "#c85319",
      "#b24a16",
      "#863913",
    ],
    warm: [
      "#faf9f7",
      "#f5f2ee",
      "#eadccb",
      "#d9c3ab",
      "#bca48e",
      "#9c8574",
      "#806958",
      "#6b5344",
      "#513b2d",
      "#3d2b1f",
    ],
    mint: [
      "#effbf7",
      "#d8f6eb",
      "#b0ecdb",
      "#80dfc6",
      "#51cfb2",
      "#2fbfa0",
      "#229b81",
      "#167c68",
      "#0f5c4c",
      "#084336",
    ],
    green: [
      "#f2faf6",
      "#e3f5ec",
      "#bfe5d0",
      "#8fd1ad",
      "#5dbb89",
      "#2e9e6b",
      "#258456",
      "#1b5f41",
      "#164d35",
      "#103e2a",
    ],
    red: [
      "#fff6f6",
      "#fce9e9",
      "#f9cbcb",
      "#f1a3a3",
      "#e97777",
      "#db4b4b",
      "#bf3535",
      "#a32b2b",
      "#8e2626",
      "#6b1b1b",
    ],
    yellow: [
      "#fffbf2",
      "#fef3dc",
      "#fbe2ac",
      "#f7d07b",
      "#f4ba47",
      "#f0a81e",
      "#b97d0c",
      "#94630a",
      "#7a5407",
      "#523503",
    ],
  },
  other: {
    brand: {
      primary: "#f97a3d",
      foreground: "#3d2b1f",
      success: "#2e9e6b",
      warning: "#f0a81e",
      danger: "#db4b4b",
    },
  },
  focusRing: "auto",
  respectReducedMotion: true,
  variantColorResolver: (input) => {
    const resolved = defaultVariantColorsResolver(input)
    const textColors: Record<string, string> = {
      satsy: "#b24a16",
      warm: "#6b5344",
      green: "#1b5f41",
      red: "#8e2626",
      yellow: "#7a5407",
      mint: "#0f5c4c",
    }
    if (input.variant !== "filled" && input.color && textColors[input.color])
      return {
        ...resolved,
        color: textColors[input.color],
        hoverColor: textColors[input.color],
      }
    if (input.color !== "satsy") return resolved
    return {
      ...resolved,
      color: input.variant === "filled" ? "#3d2b1f" : "#b24a16",
      hoverColor: input.variant === "filled" ? "#3d2b1f" : "#b24a16",
    }
  },
  components: {
    Portal: Portal.extend({ defaultProps: { className: "workspace-theme" } }),
    Button: Button.extend({
      defaultProps: { size: "md", fw: 600 },
      styles: { label: { gap: 8 }, inner: { gap: 8 } },
    }),
    ActionIcon: ActionIcon.extend({ defaultProps: { size: 40, radius: "md" } }),
    Input: Input.extend({
      defaultProps: { size: "md" },
      styles: {
        input: {
          minHeight: 44,
          background: "#fff",
          borderColor: "#eadccb",
          color: "#3d2b1f",
        },
      },
    }),
    Paper: Paper.extend({ defaultProps: { radius: "lg", shadow: "none" } }),
    NavLink: NavLink.extend({ defaultProps: { variant: "light" } }),
  },
})

const publicRoutes = new Set([
  "/",
  "/tentang-kami",
  "/kebijakan-privasi",
  "/syarat-ketentuan",
])

export function ProductUIProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const { locale } = useI18n()
  const internal = !publicRoutes.has(pathname) && !pathname.startsWith("/f/")
  return (
    <MantineProvider
      theme={theme}
      forceColorScheme="light"
      cssVariablesResolver={() => ({
        variables: {},
        light: {
          "--mantine-color-body": "#fff",
          "--mantine-color-text": "#3d2b1f",
          "--mantine-color-dimmed": "#6b5344",
          "--mantine-primary-color-contrast": "#3d2b1f",
          "--mantine-color-default-border": "#eadccb",
          "--mantine-color-default-hover": "#fff6ec",
        },
        dark: {},
      })}
    >
      <DatesProvider
        settings={{
          locale: locale === "en-US" ? "en" : "id",
          firstDayOfWeek: 1,
          weekendDays: [0, 6],
        }}
      >
        {internal ? (
          <div className="workspace-theme" data-workspace-ui>
            {children}
          </div>
        ) : (
          children
        )}
        {!internal && <Toaster />}
        <Notifications
          position="bottom-right"
          limit={3}
          zIndex={1100}
          className="workspace-theme"
        />
      </DatesProvider>
    </MantineProvider>
  )
}
