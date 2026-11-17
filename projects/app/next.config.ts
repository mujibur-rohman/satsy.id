import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  experimental: {
    optimizePackageImports: [
      "@mantine/core",
      "@mantine/hooks",
      "@mantine/dates",
      "@mantine/charts",
    ],
  },
  // Bundle mandiri berisi hanya dependensi yang benar-benar dipakai runtime,
  // supaya image produksi tidak perlu memuat seluruh node_modules. Wajib untuk
  // deployment kontainer — lihat docs/08-deployment.md bagian 5.
  output: "standalone",
  // Folder build terpisah untuk browser test (projects/e2e), supaya server
  // test tidak berebut .next dengan `npm run dev` yang sedang jalan.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Bot di daftar ini menerima metadata di <head>, bukan di-stream belakangan.
  // Daftar bawaan Next.js (html-bots.ts) belum memuat TelegramBot, padahal
  // Telegram kanal utama Satsy — tanpanya pratinjau tautan bisa kosong.
  // Opsi ini menimpa daftar bawaan, jadi daftar itu disalin utuh di sini.
  htmlLimitedBots:
    /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|TelegramBot/i,
}

export default nextConfig
