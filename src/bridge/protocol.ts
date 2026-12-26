export const PROTOCOL_VERSION = 1 as const

export const DEFAULT_ENDPOINT = 'http://127.0.0.1:17826'

export const BRIDGE_PATHS = {
  pair: '/api/v1/pair',
  submit: '/api/v1/submit',
  health: '/api/v1/health',
} as const

export interface BridgeErrorDetail {
  code?: string
  message?: string
}

export interface BridgeEnvelope {
  ok?: boolean
  message?: string
  taskId?: string
  error?: BridgeErrorDetail
}

export interface BridgeCookie {
  name: string
  value: string
  domain: string
  path: string
  secure: boolean
  httpOnly: boolean
  session: boolean
  expirationDate?: number
}

export interface PairPayload {
  protocolVersion: typeof PROTOCOL_VERSION
  code: string
  token: string
  client: {
    id: string
    name: string
  }
}

export interface SubmitPayload {
  protocolVersion: typeof PROTOCOL_VERSION
  clientId: string
  /** 实际交给 yt-dlp 的地址 */
  url: string
  /** 用户触发按钮时的页面地址 */
  pageUrl: string
  /** URL.hostname，接收端用它匹配站点配置 */
  site: string
  title?: string
  cookies: BridgeCookie[]
}
