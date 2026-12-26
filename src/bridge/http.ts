import type { BridgeEnvelope } from './protocol'
import { normalizeEndpoint } from './endpoint'
import { BridgeError } from './errors'

interface BridgeRequest {
  endpoint: string
  path: string
  method?: 'GET' | 'POST'
  token?: string
  body?: unknown
  timeout?: number
}

export interface RawBridgeResponse {
  status: number
  text: string
}

export function requestBridge({ endpoint, path, method = 'POST', token, body, timeout = 15000 }: BridgeRequest): Promise<RawBridgeResponse> {
  const url = `${normalizeEndpoint(endpoint)}${path}`
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  return new Promise<RawBridgeResponse>((resolve, reject) => {
    const rejectWith = (message: string, code = 'NETWORK_ERROR') => {
      reject(new BridgeError(message, { code }))
    }

    try {
      GM_xmlhttpRequest({
        method,
        url,
        headers,
        data: body === undefined ? undefined : JSON.stringify(body),
        timeout,
        onload: (response) => {
          if (!response.status) {
            rejectWith('无法连接接收端，请确认接收端已经启动')
            return
          }
          resolve({ status: response.status, text: response.responseText ?? '' })
        },
        onerror: () => rejectWith('无法连接接收端，请确认接收端已经启动'),
        ontimeout: () => rejectWith('接收端响应超时，请确认接收端状态', 'NETWORK_TIMEOUT'),
        onabort: () => rejectWith('请求已取消', 'REQUEST_ABORTED'),
      })
    } catch {
      rejectWith('无法连接接收端')
    }
  })
}

export function parseEnvelope(text: string): BridgeEnvelope | null {
  if (!text) return null

  try {
    const value: unknown = JSON.parse(text)
    if (value && typeof value === 'object') return value as BridgeEnvelope
  } catch {
    // 非 JSON 响应按失败处理，由调用方生成可读错误
  }
  return null
}

export function errorFromResponse(status: number, text: string): BridgeError {
  const envelope = parseEnvelope(text)
  const message = envelope?.error?.message || envelope?.message
  let fallback = `接收端返回错误（HTTP ${status}）`
  if (status === 401) fallback = '配对已失效，请重新配对'
  else if (status === 403) fallback = '接收端拒绝了请求'

  return new BridgeError(message || fallback, {
    status,
    code: envelope?.error?.code,
  })
}
