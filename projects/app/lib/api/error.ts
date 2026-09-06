/** Bentuk error tunggal milik API (`AllExceptionsFilter` di projects/api). */
export interface ErrorEnvelope {
  statusCode: number
  error: string
  message: string | string[]
  path: string
  requestId?: string
  timestamp: string
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly requestId?: string
  readonly messages: string[]

  constructor(status: number, envelope: Partial<ErrorEnvelope>) {
    const messages = toMessages(envelope.message)

    super(messages[0] ?? "Terjadi kesalahan pada server")

    this.name = "ApiError"
    this.status = status
    this.code = envelope.error ?? "UnknownError"
    this.requestId = envelope.requestId
    this.messages = messages
  }

  get isUnauthorized() {
    return this.status === 401
  }

  get isForbidden() {
    return this.status === 403
  }

  get isNotFound() {
    return this.status === 404
  }

  /** 4xx berarti permintaannya yang salah — mengulanginya tidak akan menolong. */
  get isClientError() {
    return this.status >= 400 && this.status < 500
  }
}

function toMessages(message: string | string[] | undefined): string[] {
  if (Array.isArray(message)) {
    return message.filter(Boolean)
  }

  return message ? [message] : []
}

/**
 * Kalimat yang boleh dilihat pengguna: apa yang terjadi lalu apa yang harus
 * dilakukan, tanpa minta maaf dan tanpa kata "Error:".
 */
export function messageForUser(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return "Koneksi ke server terputus. Coba lagi sebentar."
  }

  if (error.isUnauthorized) {
    return "Sesi kamu sudah habis. Masuk lagi lewat Google."
  }

  if (error.isForbidden) {
    return error.messages[0] ?? "Kamu tidak punya akses ke sini."
  }

  if (error.isNotFound) {
    return "Yang kamu cari tidak ada lagi."
  }

  if (error.status >= 500) {
    return "Server sedang bermasalah. Coba lagi sebentar."
  }

  return error.messages[0] ?? "Permintaan kamu tidak bisa diproses."
}
