const MIN_VIDEO_WIDTH = 160
const MIN_VIDEO_HEIGHT = 90

export function isElementVisible(element: Element): boolean {
  if (!element.isConnected) return false

  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return false

  const style = getComputedStyle(element)
  return style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0'
}

export function isVisibleVideo(video: HTMLVideoElement): boolean {
  if (!isElementVisible(video)) return false

  const rect = video.getBoundingClientRect()
  return rect.width >= MIN_VIDEO_WIDTH && rect.height >= MIN_VIDEO_HEIGHT
}

export function findVisibleVideos(): HTMLVideoElement[] {
  return [...document.querySelectorAll<HTMLVideoElement>('video')].filter(isVisibleVideo)
}

export function hasVisibleVideo(): boolean {
  return findVisibleVideos().length > 0
}

/**
 * 只负责“页面上是否存在可见的主视频”。没有配置、没有站点逻辑。
 * 监听 DOM 和播放事件，不轮询；SPA 切换时也能更新按钮显隐。
 */
export class VideoPresenceWatcher {
  private readonly onChange: (present: boolean) => void
  private observer: MutationObserver | undefined
  private timer: ReturnType<typeof setTimeout> | undefined
  private current = false
  private started = false

  constructor(onChange: (present: boolean) => void) {
    this.onChange = onChange
  }

  start(): void {
    if (this.started) return
    this.started = true

    this.scan()

    this.observer = new MutationObserver(this.schedule)
    this.observer.observe(document.documentElement, { childList: true, subtree: true })

    document.addEventListener('play', this.schedule, true)
    document.addEventListener('loadedmetadata', this.schedule, true)
    document.addEventListener('emptied', this.schedule, true)
    document.addEventListener('visibilitychange', this.schedule)
    window.addEventListener('resize', this.schedule, { passive: true })
  }

  private readonly schedule = (): void => {
    if (this.timer !== undefined) return

    this.timer = setTimeout(() => {
      this.timer = undefined
      this.scan()
    }, 200)
  }

  private scan(): void {
    const present = hasVisibleVideo()
    if (present === this.current) return

    this.current = present
    this.onChange(present)
  }
}
