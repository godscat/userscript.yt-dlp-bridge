import type { SubmitPayload } from './bridge/protocol'
import type { PairingResult } from './bridge/types'
import type { CurrentTarget } from './target'
import { pairReceiver, submitToReceiver } from './bridge/client'
import { collectSiteCookies } from './bridge/cookies'
import { BridgeError, errorMessage } from './bridge/errors'
import { PROTOCOL_VERSION } from './bridge/protocol'
import { clearStoredToken, getOrCreateClientId, getStoredEndpoint, getStoredToken } from './bridge/state'
import { resolveCurrentTarget } from './target'
import { BridgeUI } from './ui'
import { VideoPresenceWatcher } from './video'

export class BridgeApp {
  private readonly ui: BridgeUI
  private watcher: VideoPresenceWatcher | null = null
  private started = false

  constructor() {
    this.ui = new BridgeUI({
      onDownloadClick: () => this.handleDownload(),
    })
  }

  start(): void {
    if (this.started) return
    if (!document.body) {
      window.addEventListener('DOMContentLoaded', () => this.start(), { once: true })
      return
    }

    this.started = true
    this.ui.mount()
    this.watcher = new VideoPresenceWatcher(present => this.ui.setVisible(present))
    this.watcher.start()
    this.registerMenus()
  }

  private registerMenus(): void {
    if (typeof GM_registerMenuCommand !== 'function') return

    GM_registerMenuCommand('yt-dlp Bridge：配对 / 重新配对', () => {
      void this.handleMenuPair()
    })
    GM_registerMenuCommand('yt-dlp Bridge：忘记本机配对', () => {
      this.handleMenuUnpair()
    })
  }

  private async handleMenuPair(): Promise<void> {
    const result = await this.openPairing()
    if (result) this.ui.notify(result.message, 'success')
  }

  private handleMenuUnpair(): void {
    if (!getStoredToken()) {
      this.ui.notify('当前没有已配对的接收端', 'info')
      return
    }

    clearStoredToken()
    this.ui.notify('已清除本机配对', 'success')
  }

  private async handleDownload(): Promise<void> {
    this.ui.setBusy(true)
    try {
      // 在配对或弹窗之前固定目标，避免用户在配对期间切换抖音视频后发错作品。
      const target = resolveCurrentTarget()
      let endpoint = getStoredEndpoint()
      let token = getStoredToken()

      if (!token) {
        const paired = await this.openPairing()
        if (!paired) {
          this.ui.notify('已取消配对，未发送', 'info')
          return
        }
        endpoint = paired.endpoint
        token = paired.token
      }

      const cookies = await collectSiteCookies(target.url)
      const payload = this.buildPayload(target, cookies)

      let result
      try {
        result = await submitToReceiver(endpoint, token, payload)
      } catch (error) {
        if (!(error instanceof BridgeError) || error.status !== 401) throw error

        clearStoredToken()
        const paired = await this.openPairing()
        if (!paired) {
          this.ui.notify('配对已失效，请重新配对后再试', 'info')
          return
        }
        endpoint = paired.endpoint
        token = paired.token
        result = await submitToReceiver(endpoint, token, payload)
      }

      this.ui.notify(result.message, 'success')
    } catch (error) {
      this.ui.notify(errorMessage(error), 'error')
    } finally {
      this.ui.setBusy(false)
    }
  }

  private async openPairing(): Promise<PairingResult | null> {
    try {
      return await this.ui.pair(getStoredEndpoint(), pairReceiver)
    } catch (error) {
      this.ui.notify(errorMessage(error), 'error')
      return null
    }
  }

  private buildPayload(target: CurrentTarget, cookies: SubmitPayload['cookies']): SubmitPayload {
    return {
      protocolVersion: PROTOCOL_VERSION,
      clientId: getOrCreateClientId(),
      url: target.url,
      pageUrl: target.pageUrl,
      site: target.site,
      title: target.title,
      cookies,
    }
  }
}
