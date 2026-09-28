import { FileUploadProvider } from "@/components/dashboard/file-upload-provider"

export default function FileLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return <FileUploadProvider>{children}</FileUploadProvider>
}
