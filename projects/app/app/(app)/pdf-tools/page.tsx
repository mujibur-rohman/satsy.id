import { notFound } from "next/navigation"
import { localizedAccountMetadata } from "@/lib/metadata"

export const generateMetadata = () => localizedAccountMetadata("PDF Tools", "PDF Tools")
export default function Page() { notFound() }
