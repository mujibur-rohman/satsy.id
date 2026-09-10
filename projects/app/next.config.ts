import type { NextConfig } from "next"

const nextConfig: NextConfig = {
  // Bundle mandiri berisi hanya dependensi yang benar-benar dipakai runtime,
  // supaya image produksi tidak perlu memuat seluruh node_modules. Wajib untuk
  // deployment kontainer — lihat docs/08-deployment.md bagian 5.
  output: "standalone",
}

export default nextConfig
