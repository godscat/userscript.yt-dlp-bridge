export class BridgeError extends Error {
  readonly status: number | undefined
  readonly code: string | undefined

  constructor(message: string, options: { status?: number, code?: string } = {}) {
    super(message)
    this.name = 'BridgeError'
    this.status = options.status
    this.code = options.code
  }
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return String(error || '未知错误')
}
