import { DataPrivacyView } from "@/components/dashboard/data-privacy-view"
import { Localized } from "@/components/localized"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () =>
  localizedAccountMetadata("Data & Privasi", "Data & Privacy")

export default function Page() {
  return (
    <>
      <header className="flex flex-col gap-2">
        <h1 className="text-h1 text-foreground">
          <Localized id="Data & Privasi" en="Data & Privacy" />
        </h1>
        <p className="max-w-[60ch] text-body text-pretty text-muted-foreground">
          <Localized
            id="Unduh salinan data, lihat layanan yang memprosesnya, atau hapus akun."
            en="Download your data, see which services process it, or delete your account."
          />
        </p>
      </header>
      <DataPrivacyView />
    </>
  )
}
