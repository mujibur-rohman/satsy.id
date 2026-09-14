import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { ImageResponse } from "next/og"

/**
 * Gambar pratinjau saat tautan satsy.id dibagikan di WhatsApp, Telegram, dan
 * media sosial. Dibuat sekali saat build, lalu disajikan statis.
 *
 * Renderer-nya (satori) tidak membaca token CSS, jadi warna brand ditulis di
 * sini sebagai pengecualian. Nilainya harus sama dengan CLAUDE.md §Palet warna.
 * Font dibaca dari assets/fonts dalam format WOFF karena satori tidak
 * mendukung WOFF2 yang dipakai next/font.
 */

export const alt = "Satsy, asisten pribadi AI di WhatsApp dan Telegram"
export const size = { width: 1200, height: 630 }
export const contentType = "image/png"

const COLOR = {
  cream: "#FFF6EC",
  peach: "#FFE0C7",
  white: "#FFFFFF",
  ink: "#3D2B1F",
  inkMuted: "#6B5344",
  accentText: "#B24A16",
  primary: "#F97A3D",
  line: "#EADCCB",
}

const root = process.cwd()
const [baloo, jakarta, mascot] = await Promise.all([
  readFile(join(root, "assets/fonts/Baloo2-Bold.woff")),
  readFile(join(root, "assets/fonts/PlusJakartaSans-Medium.woff")),
  readFile(join(root, "public/mascot/product.png"), "base64"),
])

const FEATURES = ["Pengingat", "Tugas", "Jadwal", "File & foto"]

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        background: COLOR.cream,
        fontFamily: "Jakarta",
        color: COLOR.ink,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: 700,
          padding: "64px 0 56px 72px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              width: 52,
              height: 52,
              borderRadius: 999,
              background: COLOR.primary,
              color: COLOR.ink,
              fontFamily: "Baloo",
              fontSize: 34,
            }}
          >
            S
          </div>
          <span style={{ fontFamily: "Baloo", fontSize: 40 }}>Satsy</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontFamily: "Baloo",
              fontSize: 80,
              lineHeight: 1.05,
            }}
          >
            <span>Butuh apa?</span>
            <span>Chat Satsy aja.</span>
          </div>
          <span
            style={{ fontSize: 28, lineHeight: 1.35, color: COLOR.inkMuted }}
          >
            Asisten pribadi AI di WhatsApp dan Telegram
          </span>
          <div style={{ display: "flex", gap: 12, marginTop: 8 }}>
            {FEATURES.map((feature) => (
              <span
                key={feature}
                style={{
                  display: "flex",
                  padding: "8px 20px",
                  borderRadius: 999,
                  border: `2px solid ${COLOR.line}`,
                  background: COLOR.white,
                  fontSize: 24,
                }}
              >
                {feature}
              </span>
            ))}
          </div>
        </div>

        <span style={{ fontSize: 28, color: COLOR.accentText }}>satsy.id</span>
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
            position: "absolute",
            width: 440,
            height: 440,
            borderRadius: 999,
            background: COLOR.peach,
          }}
        />
        <img
          src={`data:image/png;base64,${mascot}`}
          width={414}
          height={440}
          alt=""
          style={{ position: "relative" }}
        />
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
