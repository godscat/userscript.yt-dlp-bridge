import { normalizeEndpoint } from './endpoint'
import { DEFAULT_ENDPOINT } from './protocol'

const ENDPOINT_KEY = 'ytdlp-bridge.endpoint'
const TOKEN_KEY = 'ytdlp-bridge.token'
const CLIENT_ID_KEY = 'ytdlp-bridge.clientId'

export function getStoredEndpoint(): string {
  const stored = GM_getValue<string>(ENDPOINT_KEY, DEFAULT_ENDPOINT)
  if (typeof stored !== 'string' || !stored) return DEFAULT_ENDPOINT

  try {
    return normalizeEndpoint(stored)
  } catch {
    return DEFAULT_ENDPOINT
  }
}

export function getStoredToken(): string | null {
  const token = GM_getValue<string>(TOKEN_KEY, '')
  return typeof token === 'string' && token ? token : null
}

export function savePairing(endpoint: string, token: string): void {
  GM_setValue(ENDPOINT_KEY, endpoint)
  GM_setValue(TOKEN_KEY, token)
}

export function clearStoredToken(): void {
  GM_setValue(TOKEN_KEY, '')
}

export function createToken(): string {
  return randomHex(32)
}

export function getOrCreateClientId(): string {
  const existing = GM_getValue<string>(CLIENT_ID_KEY, '')
  if (typeof existing === 'string' && existing) return existing

  const id = randomHex(16)
  GM_setValue(CLIENT_ID_KEY, id)
  return id
}

export function getClientName(): string {
  let name = 'yt-dlp Bridge'
  try {
    if (typeof GM_info !== 'undefined' && GM_info.script?.name) name = GM_info.script.name
  } catch {
    // GM_info 不可用时使用默认名称
  }

  const browser = detectBrowser()

  return browser ? `${name} (${browser})` : name
}

function detectBrowser(): string {
  const ua = navigator.userAgent
  if (ua.includes('Edg/')) return 'Edge'
  if (ua.includes('Firefox/')) return 'Firefox'
  if (ua.includes('Chrome/')) return 'Chrome'
  if (ua.includes('Safari/')) return 'Safari'
  return ''
}

function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}
