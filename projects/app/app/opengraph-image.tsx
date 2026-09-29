import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"

/** Pratinjau tautan Satsy untuk WhatsApp, Telegram, dan media sosial. */
export const alt =
  "Satsy — Butuh apa? Chat Satsy aja. Pengingat, keuangan, acara, tugas, file dan foto, serta catatan."
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

// Satori tidak membaca CSS variables. Nilai ini mengikuti palet brand Satsy.
const COLOR = {
  cream: "#FFF6EC",
  peach: "#FFE0C7",
  white: "#FFFFFF",
  ink: "#3D2B1F",
  inkMuted: "#6B5344",
  accentText: "#B24A16",
  primary: "#F97A3D",
  line: "#EADCCB",
  mint: "#D9F4E9",
  yellow: "#FFF0C7",
}

const root = process.cwd()
const [baloo, jakarta, mascot, icon] = await Promise.all([
  readFile(join(root, "assets/fonts/Baloo2-Bold.woff")),
  readFile(join(root, "assets/fonts/PlusJakartaSans-Medium.woff")),
  readFile(join(root, "public/mascot/product.png"), "base64"),
  readFile(join(root, "app/icon.png"), "base64"),
])

const features = [
  { label: "Pengingat", background: COLOR.white },
  { label: "Keuangan", background: COLOR.peach },
  { label: "Acara", background: COLOR.yellow },
  { label: "Tugas", background: COLOR.white },
  { label: "File & foto", background: COLOR.mint },
  { label: "Catatan", background: COLOR.white },
]

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width: "100%",
        height: "100%",
        position: "relative",
        overflow: "hidden",
        background: COLOR.cream,
        color: COLOR.ink,
        fontFamily: "Jakarta",
      }}
    >
      <div
        style={{
          display: "flex",
          position: "absolute",
          width: 390,
          height: 390,
          borderRadius: 999,
          background: COLOR.peach,
          top: -185,
          right: -165,
        }}
      />
      <div
        style={{
          display: "flex",
          position: "absolute",
          width: 175,
          height: 175,
          borderRadius: 999,
          border: `2px solid ${COLOR.line}`,
          bottom: -95,
          left: -90,
        }}
      />

      <div
        style={{
          display: "flex",
          width: "100%",
          height: 486,
          padding: "44px 60px 0 64px",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width: 660,
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <img
              src={`data:image/png;base64,${icon}`}
              width={58}
              height={58}
              alt=""
            />
            <span style={{ fontFamily: "Baloo", fontSize: 42, lineHeight: 1 }}>
              Satsy
            </span>
          </div>

          <span
            style={{
              marginTop: 48,
              fontSize: 19,
              letterSpacing: 1.5,
              color: COLOR.accentText,
            }}
          >
            ASISTEN AI PERSONAL DI CHAT KAMU
          </span>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              marginTop: 12,
              fontFamily: "Baloo",
              fontSize: 73,
              lineHeight: 0.98,
              letterSpacing: -1.5,
            }}
          >
            <span>Butuh apa?</span>
            <span>Chat Satsy aja.</span>
          </div>
          <span
            style={{
              marginTop: 22,
              width: 590,
              fontSize: 26,
              lineHeight: 1.28,
              color: COLOR.inkMuted,
            }}
          >
            Ceritakan lewat chat, Satsy bakal bantu dengan satset.
          </span>
          <div style={{ display: "flex", gap: 10, marginTop: 22 }}>
            {[
              { label: "WhatsApp", background: COLOR.mint },
              { label: "Telegram", background: COLOR.white },
            ].map((channel) => (
              <span
                key={channel.label}
                style={{
                  display: "flex",
                  alignItems: "center",
                  padding: "8px 16px",
                  borderRadius: 999,
                  border: `2px solid ${COLOR.line}`,
                  background: channel.background,
                  color: COLOR.ink,
                  fontSize: 19,
                }}
              >
                {channel.label}
              </span>
            ))}
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
          }}
        >
          <div
            style={{
              display: "flex",
              position: "absolute",
              width: 370,
              height: 370,
              borderRadius: 999,
              background: COLOR.peach,
              top: 68,
              left: 10,
            }}
          />
          <div
            style={{
              display: "flex",
              position: "absolute",
              width: 32,
              height: 32,
              borderRadius: 999,
              background: COLOR.yellow,
              top: 66,
              left: 13,
            }}
          />
          <img
            src={`data:image/png;base64,${mascot}`}
            width={360}
            height={382}
            alt=""
            style={{ position: "absolute", top: 48, left: 20 }}
          />
          <div
            style={{
              display: "flex",
              position: "absolute",
              alignItems: "center",
              justifyContent: "center",
              top: 34,
              right: -3,
              padding: "11px 22px",
              borderRadius: 999,
              border: `2px solid ${COLOR.line}`,
              background: COLOR.white,
              color: COLOR.accentText,
              fontFamily: "Baloo",
              fontSize: 26,
              transform: "rotate(8deg)",
            }}
          >
            Siap bantu!
          </div>
        </div>
      </div>

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: 144,
          padding: "15px 58px 22px 64px",
          background: COLOR.white,
          borderTop: `2px solid ${COLOR.line}`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 12,
          }}
        >
          <span style={{ color: COLOR.inkMuted, fontSize: 18 }}>
            Yang bisa kamu titip ke Satsy
          </span>
          <span style={{ color: COLOR.accentText, fontSize: 18 }}>
            satsy.id
          </span>
        </div>
        <div style={{ display: "flex", width: "100%", gap: 10 }}>
          {features.map((feature) => (
            <div
              key={feature.label}
              style={{
                display: "flex",
                flex: 1,
                alignItems: "center",
                justifyContent: "center",
                height: 52,
                borderRadius: 15,
                border: `2px solid ${COLOR.line}`,
                background: feature.background,
                fontSize: 20,
                whiteSpace: "nowrap",
              }}
            >
              {feature.label}
            </div>
          ))}
        </div>
      </div>
    </div>,
    {
      ...size,
      fonts: [
        { name: "Baloo", data: baloo, weight: 700, style: "normal" },
        { name: "Jakarta", data: jakarta, weight: 500, style: "normal" },
      ],
    }
  )
}
