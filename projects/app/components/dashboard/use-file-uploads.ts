"use client"

import { useRef, useState } from "react"
import { useQueryClient } from "@tanstack/react-query"

import { attachmentsApi } from "@/lib/api/attachments"
import { messageForUser } from "@/lib/api/error"
import { queryKeys } from "@/lib/query/keys"

type UploadStatus =
  "queued" | "uploading" | "finalizing" | "paused" | "failed" | "done"

export type FileUpload = {
  id: number
  name: string
  size: number
  progress: number
  status: UploadStatus
  error?: string
}

type Task = FileUpload & {
  file: File
  folderId: string | null
  session?: { token: string; uploadId: string; partSize: number }
  completedParts: number
  xhr?: XMLHttpRequest
  cancelled?: boolean
}

const CONCURRENT_FILES = 3
const stopped = (task: Task) => task.cancelled || task.status === "paused"

function putPart(
  url: string,
  part: Blob,
  task: Task,
  publish: () => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    task.xhr = xhr
    xhr.open("PUT", url)
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable || !task.session) return
      const bytes = task.completedParts * task.session.partSize + event.loaded
      task.progress = Math.min(
        100,
        Math.round((bytes / Math.max(task.size, 1)) * 100)
      )
      publish()
    }
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`Upload failed (${xhr.status})`))
    xhr.onerror = () =>
      reject(new Error("Koneksi unggahan terputus. Coba lanjutkan."))
    xhr.onabort = () => reject(new DOMException("Upload paused", "AbortError"))
    xhr.send(part)
  })
}

/** A page-local queue: each file keeps its S3 multipart session across pauses. */
export function useFileUploads() {
  const queryClient = useQueryClient()
  const tasks = useRef(new Map<number, Task>())
  const sequence = useRef(0)
  const running = useRef(0)
  const [uploads, setUploads] = useState<FileUpload[]>([])

  function publish() {
    setUploads(
      [...tasks.current.values()].map(
        ({ id, name, size, progress, status, error }) => ({
          id,
          name,
          size,
          progress,
          status,
          error,
        })
      )
    )
  }

  async function run(task: Task) {
    running.current++
    task.status = "uploading"
    task.error = undefined
    publish()
    try {
      if (!task.session) {
        task.session = await attachmentsApi.startMultipart(
          task.file,
          task.folderId
        )
      }
      if (stopped(task)) return
      const session = task.session
      const partCount = Math.ceil(task.size / session.partSize)
      while (task.completedParts < partCount) {
        if (stopped(task)) return
        const number = task.completedParts + 1
        const { url } = await attachmentsApi.signPart(
          session.token,
          session.uploadId,
          number
        )
        if (stopped(task)) return
        const start = task.completedParts * session.partSize
        try {
          await putPart(
            url,
            task.file.slice(
              start,
              Math.min(start + session.partSize, task.size)
            ),
            task,
            publish
          )
        } finally {
          task.xhr = undefined
        }
        task.completedParts++
        task.progress = Math.round(
          (Math.min(task.completedParts * session.partSize, task.size) /
            Math.max(task.size, 1)) *
            100
        )
        publish()
      }
      if (stopped(task)) return
      task.status = "finalizing"
      publish()
      await attachmentsApi.completeMultipart(session.token, session.uploadId)
      task.status = "done"
      task.progress = 100
      queryClient.invalidateQueries({ queryKey: queryKeys.attachments.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.folders.all })
    } catch (error) {
      if (!stopped(task)) {
        task.status = "failed"
        task.error = messageForUser(error)
        task.progress = Math.round(
          ((task.completedParts * (task.session?.partSize ?? 0)) /
            Math.max(task.size, 1)) *
            100
        )
      }
    } finally {
      if (task.cancelled && task.session) {
        void attachmentsApi
          .cancelMultipart(task.session.token, task.session.uploadId)
          .catch(() => undefined)
      }
      running.current--
      publish()
      schedule()
    }
  }

  function schedule() {
    for (const task of tasks.current.values()) {
      if (running.current >= CONCURRENT_FILES) break
      if (task.status === "queued") void run(task)
    }
  }

  function add(files: FileList | File[], folderId: string | null) {
    for (const file of Array.from(files)) {
      const id = ++sequence.current
      tasks.current.set(id, {
        id,
        name: file.name,
        size: file.size,
        progress: 0,
        status: "queued",
        file,
        folderId,
        completedParts: 0,
      })
    }
    publish()
    schedule()
  }

  function pause(id: number) {
    const task = tasks.current.get(id)
    if (!task || !["uploading", "queued"].includes(task.status)) return
    task.status = "paused"
    task.xhr?.abort()
    task.progress = Math.round(
      ((task.completedParts * (task.session?.partSize ?? 0)) /
        Math.max(task.size, 1)) *
        100
    )
    publish()
  }

  function resume(id: number) {
    const task = tasks.current.get(id)
    if (!task || !["paused", "failed"].includes(task.status)) return
    task.status = "queued"
    task.error = undefined
    publish()
    schedule()
  }

  function cancel(id: number) {
    const task = tasks.current.get(id)
    if (!task || task.status === "done" || task.status === "finalizing") return
    task.cancelled = true
    task.xhr?.abort()
    tasks.current.delete(id)
    if (task.session && task.status !== "uploading") {
      void attachmentsApi
        .cancelMultipart(task.session.token, task.session.uploadId)
        .catch(() => undefined)
    }
    publish()
  }

  function clearFinished() {
    for (const [id, task] of tasks.current) {
      if (task.status === "done") tasks.current.delete(id)
    }
    publish()
  }

  return { uploads, add, pause, resume, cancel, clearFinished }
}
