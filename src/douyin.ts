import { BridgeError } from './bridge/errors'
import { findVisibleVideos, isElementVisible } from './video'

const DOUYIN_ROOT = 'douyin.com'
const DOUYIN_ID_RE = /^\d{6,}$/
const DOUYIN_DETAIL_PATH_RE = /^\/(?:share\/)?(video|note)\/(\d+)(?:\/|$)/
const DOUYIN_VIDEO_LINK_RE = /\/video\/(\d+)(?:[/?#]|$)/

export function isDouyinHostname(hostname: string): boolean {
  return hostname === DOUYIN_ROOT || hostname.endsWith(`.${DOUYIN_ROOT}`)
}

/**
 * 抖音推荐流的地址通常固定在 /?recommend=1，不能直接交给 yt-dlp。
 * 优先从详情页地址取作品 id；否则从当前可见的推荐视频容器读取 data-e2e-vid。
 */
export function resolveDouyinTarget(pageUrl: string): string {
  const url = new URL(pageUrl)
  if (!isDouyinHostname(url.hostname)) throw new BridgeError('当前页面不是抖音页面', { code: 'NOT_DOUYIN' })

  const fromPath = parseDetailPath(url.pathname)
  if (fromPath) return canonicalDetailUrl(fromPath.kind, fromPath.id)

  const currentId = findCurrentAwemeId()
  if (currentId) return canonicalDetailUrl('video', currentId)

  throw new BridgeError('未能识别当前抖音视频，请打开视频详情页后再试', { code: 'DOUYIN_NOT_FOUND' })
}

function parseDetailPath(pathname: string): { kind: 'video' | 'note', id: string } | null {
  const match = DOUYIN_DETAIL_PATH_RE.exec(pathname)
  if (!match?.[1] || !match[2]) return null
  return { kind: match[1] as 'video' | 'note', id: match[2] }
}

function canonicalDetailUrl(kind: 'video' | 'note', id: string): string {
  return `https://www.douyin.com/${kind}/${id}`
}

function findCurrentAwemeId(): string | null {
  const activeFeeds = [...document.querySelectorAll<HTMLElement>('[data-e2e="feed-active-video"]')]
    .filter(isElementVisible)
  const preferredFeed = activeFeeds.find(feed => feed.closest('[data-e2e="modal-video-container"]')) ?? activeFeeds[0]

  if (preferredFeed) {
    const id = readAwemeId(preferredFeed) ?? findAncestorAwemeId(preferredFeed) ?? findLinkAwemeId(preferredFeed)
    if (id) return id
  }

  const videos = findVisibleVideos().sort((a, b) => {
    const aRect = a.getBoundingClientRect()
    const bRect = b.getBoundingClientRect()
    return (bRect.width * bRect.height) - (aRect.width * aRect.height)
  })
  for (const video of videos) {
    const id = findAncestorAwemeId(video)
    if (id) return id
  }

  return null
}

function readAwemeId(element: Element): string | null {
  const value = element.getAttribute('data-e2e-vid')
  return value && DOUYIN_ID_RE.test(value) ? value : null
}

function findAncestorAwemeId(start: Element): string | null {
  let current: Element | null = start
  let depth = 0
  while (current && current !== document.body && current !== document.documentElement && depth < 40) {
    const id = readAwemeId(current)
    if (id) return id
    current = current.parentElement
    depth += 1
  }
  return null
}

function findLinkAwemeId(root: Element): string | null {
  if (root.matches('a[href]')) {
    const id = readVideoLinkId(root)
    if (id) return id
  }

  for (const anchor of root.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const id = readVideoLinkId(anchor)
    if (id) return id
  }
  return null
}

function readVideoLinkId(anchor: Element): string | null {
  const href = anchor.getAttribute('href')
  const id = href ? DOUYIN_VIDEO_LINK_RE.exec(href)?.[1] : null
  return id && DOUYIN_ID_RE.test(id) ? id : null
}
