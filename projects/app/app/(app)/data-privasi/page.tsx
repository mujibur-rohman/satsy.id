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
        <p className="max-w-[64ch] text-body text-pretty text-muted-foreground">
          <Localized
            id="Pahami cara datamu diproses dan disimpan, unduh salinannya, atau hapus akun."
            en="Understand how your data is processed and stored, download a copy, or delete your account."
          />
        </p>
      </header>
      <DataPrivacyView />
    </>
  )
}
