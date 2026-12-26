import type { BridgeCookie } from './protocol'

const FAILED_MESSAGE = '[yt-dlp Bridge] 读取站点 Cookie 失败，将只发送链接'

/**
 * 读取目标 URL 和站点根 URL 可用的 Cookie，去重后返回。
 * 失败不阻塞下载；接收端仍可以使用自己站点配置中的 Cookie 文件。
 */
export async function collectSiteCookies(targetUrl: string): Promise<BridgeCookie[]> {
  if (typeof GM_cookie === 'undefined') return []

  let target: URL
  try {
    target = new URL(targetUrl)
  } catch {
    return []
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') return []

  const queryUrls = [...new Set([target.href, `${target.origin}/`])]
  const results = await Promise.allSettled(queryUrls.map(url => listCookies(url)))
  const cookies = new Map<string, BridgeCookie>()
  let failed = false

  for (const result of results) {
    if (result.status === 'rejected') {
      failed = true
      continue
    }
    for (const cookie of result.value) {
      const key = `${cookie.domain}\n${cookie.path}\n${cookie.name}`
      if (!cookies.has(key)) cookies.set(key, toBridgeCookie(cookie))
    }
  }

  if (failed) console.info(FAILED_MESSAGE)

  return [...cookies.values()]
}

function listCookies(url: string): Promise<Tampermonkey.Cookie[]> {
  return new Promise((resolve, reject) => {
    try {
      GM_cookie.list({ url }, (cookies, error) => {
        if (error) {
          reject(new Error(error))
          return
        }
        resolve(Array.isArray(cookies) ? cookies : [])
      })
    } catch (error) {
      reject(error instanceof Error ? error : new Error('Cookie 读取失败'))
    }
  })
}

function toBridgeCookie(cookie: Tampermonkey.Cookie): BridgeCookie {
  const result: BridgeCookie = {
    name: cookie.name,
    value: cookie.value,
    domain: cookie.domain,
    path: cookie.path,
    secure: cookie.secure,
    httpOnly: cookie.httpOnly,
    session: cookie.session,
  }
  if (typeof cookie.expirationDate === 'number' && Number.isFinite(cookie.expirationDate)) result.expirationDate = cookie.expirationDate
  return result
}
