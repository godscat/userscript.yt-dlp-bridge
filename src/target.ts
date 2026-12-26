import { isDouyinHostname, resolveDouyinTarget } from './douyin'

export interface CurrentTarget {
  /** 交给 yt-dlp 的地址：抖音为详情页，其他站点为当前页地址 */
  url: string
  pageUrl: string
  site: string
  title: string
}

export function resolveCurrentTarget(): CurrentTarget {
  const pageUrl = location.href
  const hostname = location.hostname
  const url = isDouyinHostname(hostname) ? resolveDouyinTarget(pageUrl) : pageUrl

  return {
    url,
    pageUrl,
    site: new URL(url).hostname,
    title: document.title,
  }
}
