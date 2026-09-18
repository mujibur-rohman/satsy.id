import { PdfToolsView } from "@/components/dashboard/pdf-tools-view"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () => localizedAccountMetadata("PDF Tools", "PDF Tools")
export default function Page() { return <PdfToolsView /> }
