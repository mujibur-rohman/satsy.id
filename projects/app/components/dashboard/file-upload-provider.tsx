"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react"
import { useParams } from "next/navigation"
import { FileUploadPanel } from "./file-upload-panel"
import { useFileUploads } from "./use-file-uploads"

type UploadContext = {
  add: (files: FileList, folderId: string | null) => void
  openPicker: (folderId: string | null) => void
}

const Context = createContext<UploadContext | null>(null)

export function FileUploadProvider({ children }: { children: ReactNode }) {
  const uploads = useFileUploads()
  const params = useParams<{ folderId?: string }>()
  const picker = useRef<HTMLInputElement>(null)
  const targetFolder = useRef<string | null>(null)
  const addRef = useRef(uploads.add)
  useEffect(() => {
    addRef.current = uploads.add
  }, [uploads.add])

  const openPicker = useCallback((folderId: string | null) => {
    targetFolder.current = folderId
    picker.current?.click()
  }, [])
  const add = useCallback((files: FileList, folderId: string | null) => {
    addRef.current(files, folderId)
  }, [])
  const actions = useMemo(() => ({ add, openPicker }), [add, openPicker])

  return (
    <Context.Provider value={actions}>
      {children}
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          if (event.target.files)
            uploads.add(event.target.files, targetFolder.current)
          event.target.value = ""
        }}
      />
      <FileUploadPanel
        uploads={uploads.uploads}
        onAdd={() => openPicker(params.folderId ?? null)}
        onPause={uploads.pause}
        onResume={uploads.resume}
        onCancel={uploads.cancel}
        onClearFinished={uploads.clearFinished}
      />
    </Context.Provider>
  )
}

export function useFileUploadActions() {
  const context = useContext(Context)
  if (!context) throw new Error("FileUploadProvider is missing")
  return context
}
