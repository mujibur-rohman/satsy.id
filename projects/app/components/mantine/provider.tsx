"use client"

import { useTheme } from "next-themes"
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
  localStorageColorSchemeManager,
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
    sizes: {
      h1: { fontSize: "24px", lineHeight: "1.3" },
      h2: { fontSize: "20px", lineHeight: "1.35" },
      h3: { fontSize: "17px", lineHeight: "1.4" },
      h4: { fontSize: "15px", lineHeight: "1.4" },
    },
  },
  defaultRadius: "md",
  fontSizes: { xs: "12px", sm: "13px", md: "14px", lg: "16px", xl: "20px" },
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
      satsy: "var(--primary-text)",
      warm: "var(--muted-foreground)",
      green: "var(--success-text)",
      red: "var(--destructive-text)",
      yellow: "var(--warning-text)",
      mint: "var(--mint-text)",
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
      color:
        input.variant === "filled"
          ? "var(--primary-foreground)"
          : "var(--primary-text)",
      hoverColor:
        input.variant === "filled"
          ? "var(--primary-foreground)"
          : "var(--primary-text)",
    }
  },
  components: {
    Portal: Portal.extend({ defaultProps: { className: "workspace-theme" } }),
    Button: Button.extend({
      defaultProps: { size: "sm", fw: 600 },
      styles: { label: { gap: 6 }, inner: { gap: 6 } },
      vars: (_theme, props) =>
        (!props.color || props.color === "satsy") &&
        (!props.variant || props.variant === "filled")
          ? {
              root: {
                "--button-bg": "var(--action-primary)",
                "--button-color": "#fff",
                "--button-hover": "var(--action-primary-hover)",
                "--button-hover-color": "#fff",
              },
            }
          : { root: {} },
    }),
    ActionIcon: ActionIcon.extend({ defaultProps: { size: 32, radius: "md" } }),
    Input: Input.extend({
      defaultProps: { size: "sm" },
      styles: {
        input: {
          minHeight: 36,
          background: "var(--card)",
          borderColor: "var(--border)",
          color: "var(--foreground)",
        },
      },
    }),
    Paper: Paper.extend({
      defaultProps: { radius: "md", shadow: "none" },
      styles: { root: { background: "var(--card)" } },
    }),
    NavLink: NavLink.extend({
      defaultProps: { variant: "light", color: "satsy" },
    }),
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
  const { resolvedTheme } = useTheme()
  const internal = !publicRoutes.has(pathname) && !pathname.startsWith("/f/")
  return (
    <MantineProvider
      theme={theme}
      defaultColorScheme="auto"
      colorSchemeManager={localStorageColorSchemeManager({ key: "theme" })}
      forceColorScheme={
        resolvedTheme === "dark"
          ? "dark"
          : resolvedTheme === "light"
            ? "light"
            : undefined
      }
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
        dark: {
          "--mantine-color-body": "#1b1310",
          "--mantine-color-text": "#f5e9de",
          "--mantine-color-dimmed": "#bfa893",
          "--mantine-primary-color-contrast": "#1b1310",
          "--mantine-color-default": "#291d18",
          "--mantine-color-default-border": "#3f2e25",
          "--mantine-color-default-hover": "#33241d",
        },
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
