import type { PairingResult } from './bridge/types'
import { errorMessage } from './bridge/errors'

export type PairSubmitter = (endpoint: string, code: string) => Promise<PairingResult>

export interface BridgeUIHandlers {
  onDownloadClick: () => void | Promise<void>
}

type ToastKind = 'info' | 'success' | 'error'

export class BridgeUI {
  private readonly handlers: BridgeUIHandlers
  private readonly root: HTMLDivElement
  private readonly button: HTMLButtonElement
  private readonly buttonLabel: HTMLSpanElement
  private readonly toast: HTMLDivElement
  private readonly modalBackdrop: HTMLDivElement
  private readonly modal: HTMLDivElement
  private readonly endpointInput: HTMLInputElement
  private readonly codeInput: HTMLInputElement
  private readonly formError: HTMLDivElement
  private readonly submitButton: HTMLButtonElement
  private readonly cancelButton: HTMLButtonElement
  private toastTimer: ReturnType<typeof setTimeout> | undefined
  private busy = false
  private modalOpen = false
  private modalBusy = false
  private lastFocusedElement: HTMLElement | null = null
  private pairSubmitter: PairSubmitter | null = null
  private pairResolve: ((result: PairingResult | null) => void) | null = null
  private pairPromise: Promise<PairingResult | null> | null = null

  constructor(handlers: BridgeUIHandlers) {
    this.handlers = handlers

    this.root = document.createElement('div')
    this.root.className = 'ytb-root'
    this.root.dataset.ytdlpBridge = '1'

    this.button = document.createElement('button')
    this.button.type = 'button'
    this.button.className = 'ytb-button ytb-hidden'
    this.button.title = '把当前视频发送给本机 yt-dlp'
    this.button.setAttribute('aria-label', '把当前视频发送给本机 yt-dlp')
    this.button.addEventListener('click', this.handleButtonClick)

    const icon = document.createElement('span')
    icon.className = 'ytb-button-icon'
    icon.setAttribute('aria-hidden', 'true')
    icon.textContent = '↓'

    this.buttonLabel = document.createElement('span')
    this.buttonLabel.className = 'ytb-button-label'
    this.buttonLabel.textContent = 'yt-dlp'
    this.button.append(icon, this.buttonLabel)

    this.toast = document.createElement('div')
    this.toast.className = 'ytb-toast'
    this.toast.setAttribute('role', 'status')
    this.toast.setAttribute('aria-live', 'polite')
    this.toast.dataset.kind = 'info'

    this.modalBackdrop = document.createElement('div')
    this.modalBackdrop.className = 'ytb-modal-backdrop ytb-hidden'
    this.modalBackdrop.setAttribute('aria-hidden', 'true')

    this.modal = document.createElement('div')
    this.modal.className = 'ytb-modal'
    this.modal.setAttribute('role', 'dialog')
    this.modal.setAttribute('aria-modal', 'true')
    this.modal.setAttribute('aria-labelledby', 'ytb-pair-title')

    const title = document.createElement('h2')
    title.id = 'ytb-pair-title'
    title.className = 'ytb-modal-title'
    title.textContent = '配对 yt-dlp 接收端'

    const description = document.createElement('p')
    description.className = 'ytb-modal-description'
    description.textContent = '在接收端打开配对后，输入它显示的一次性配对码。发送端会生成一个令牌并交给接收端。'

    const form = document.createElement('form')
    form.className = 'ytb-pair-form'
    form.noValidate = true

    const endpointField = document.createElement('label')
    endpointField.className = 'ytb-field'
    const endpointLabel = document.createElement('span')
    endpointLabel.className = 'ytb-label-text'
    endpointLabel.textContent = '接收端地址'
    this.endpointInput = document.createElement('input')
    this.endpointInput.type = 'text'
    this.endpointInput.className = 'ytb-input'
    this.endpointInput.setAttribute('inputmode', 'url')
    this.endpointInput.setAttribute('autocomplete', 'off')
    this.endpointInput.setAttribute('autocapitalize', 'off')
    this.endpointInput.setAttribute('autocorrect', 'off')
    this.endpointInput.spellcheck = false
    endpointField.append(endpointLabel, this.endpointInput)

    const codeField = document.createElement('label')
    codeField.className = 'ytb-field'
    const codeLabel = document.createElement('span')
    codeLabel.className = 'ytb-label-text'
    codeLabel.textContent = '配对码'
    this.codeInput = document.createElement('input')
    this.codeInput.type = 'text'
    this.codeInput.className = 'ytb-input'
    this.codeInput.setAttribute('autocomplete', 'one-time-code')
    this.codeInput.setAttribute('autocapitalize', 'off')
    this.codeInput.setAttribute('autocorrect', 'off')
    this.codeInput.setAttribute('maxlength', '64')
    this.codeInput.spellcheck = false
    codeField.append(codeLabel, this.codeInput)

    const hint = document.createElement('p')
    hint.className = 'ytb-hint'
    hint.textContent = '配对码由接收端生成，通常只显示一次。'

    this.formError = document.createElement('div')
    this.formError.className = 'ytb-form-error'
    this.formError.setAttribute('role', 'alert')

    const actions = document.createElement('div')
    actions.className = 'ytb-actions'

    this.cancelButton = document.createElement('button')
    this.cancelButton.type = 'button'
    this.cancelButton.className = 'ytb-btn ytb-btn-secondary'
    this.cancelButton.textContent = '取消'
    this.cancelButton.addEventListener('click', () => this.finishPairing(null))

    this.submitButton = document.createElement('button')
    this.submitButton.type = 'submit'
    this.submitButton.className = 'ytb-btn ytb-btn-primary'
    this.submitButton.textContent = '配对'

    actions.append(this.cancelButton, this.submitButton)
    form.append(endpointField, codeField, hint, this.formError, actions)
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      void this.submitPairingForm()
    })

    this.modal.append(title, description, form)
    this.modalBackdrop.append(this.modal)
    this.modalBackdrop.addEventListener('click', (event) => {
      if (event.target === this.modalBackdrop && !this.modalBusy) this.finishPairing(null)
    })
    this.modal.addEventListener('keydown', this.handleModalKeydown)
    this.modal.addEventListener('keyup', this.stopKeyPropagation)
    this.modal.addEventListener('keypress', this.stopKeyPropagation)

    this.root.append(this.button, this.toast, this.modalBackdrop)
  }

  mount(): void {
    if (!document.body.contains(this.root)) document.body.append(this.root)
  }

  setVisible(visible: boolean): void {
    this.button.classList.toggle('ytb-hidden', !visible)
  }

  setBusy(busy: boolean): void {
    if (this.busy === busy) return

    this.busy = busy
    this.button.disabled = busy
    this.button.classList.toggle('ytb-button-busy', busy)
    this.buttonLabel.textContent = busy ? '发送中' : 'yt-dlp'
  }

  notify(message: string, kind: ToastKind = 'info'): void {
    this.toast.textContent = message
    this.toast.dataset.kind = kind
    this.toast.classList.add('ytb-toast-visible')

    clearTimeout(this.toastTimer)
    this.toastTimer = setTimeout(() => {
      this.toast.classList.remove('ytb-toast-visible')
    }, kind === 'error' ? 6000 : 3200)
  }

  pair(defaultEndpoint: string, submitter: PairSubmitter): Promise<PairingResult | null> {
    if (this.pairPromise) {
      this.focusCodeInput()
      return this.pairPromise
    }

    this.pairPromise = new Promise<PairingResult | null>((resolve) => {
      this.pairResolve = resolve
    })
    this.pairSubmitter = submitter
    this.endpointInput.value = defaultEndpoint
    this.codeInput.value = ''
    this.formError.textContent = ''
    this.openModal()
    return this.pairPromise
  }

  private readonly handleButtonClick = (event: MouseEvent): void => {
    event.preventDefault()
    event.stopPropagation()
    if (this.busy) return

    void Promise.resolve(this.handlers.onDownloadClick()).catch((error) => {
      this.notify(errorMessage(error), 'error')
    })
  }

  private openModal(): void {
    this.modalOpen = true
    this.lastFocusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null
    this.setModalBusy(false)
    this.modalBackdrop.classList.remove('ytb-hidden')
    this.modalBackdrop.setAttribute('aria-hidden', 'false')
    setTimeout(() => this.focusCodeInput(), 0)
  }

  private closeModal(): void {
    this.modalOpen = false
    this.modalBackdrop.classList.add('ytb-hidden')
    this.modalBackdrop.setAttribute('aria-hidden', 'true')

    const previous = this.lastFocusedElement
    this.lastFocusedElement = null
    if (previous?.isConnected) previous.focus({ preventScroll: true })
  }

  private finishPairing(result: PairingResult | null): void {
    const resolve = this.pairResolve
    this.pairResolve = null
    this.pairSubmitter = null
    this.pairPromise = null
    this.setModalBusy(false)
    this.closeModal()
    resolve?.(result)
  }

  private async submitPairingForm(): Promise<void> {
    if (this.modalBusy || !this.pairSubmitter) return

    const endpoint = this.endpointInput.value.trim()
    const code = this.codeInput.value.trim()
    if (!endpoint) {
      this.showFormError('请输入接收端地址')
      this.endpointInput.focus()
      return
    }
    if (!code) {
      this.showFormError('请输入接收端显示的配对码')
      this.codeInput.focus()
      return
    }

    this.showFormError('')
    this.setModalBusy(true)
    try {
      const result = await this.pairSubmitter(endpoint, code)
      this.finishPairing(result)
    } catch (error) {
      this.setModalBusy(false)
      this.showFormError(errorMessage(error))
      this.codeInput.focus()
      this.codeInput.select()
    }
  }

  private setModalBusy(busy: boolean): void {
    this.modalBusy = busy
    this.endpointInput.disabled = busy
    this.codeInput.disabled = busy
    this.cancelButton.disabled = busy
    this.submitButton.disabled = busy
    this.submitButton.textContent = busy ? '配对中…' : '配对'
  }

  private showFormError(message: string): void {
    this.formError.textContent = message
  }

  private focusCodeInput(): void {
    if (this.modalOpen && !this.modalBusy) this.codeInput.focus()
  }

  private readonly handleModalKeydown = (event: KeyboardEvent): void => {
    event.stopPropagation()
    if (event.key === 'Escape') {
      if (!this.modalBusy) {
        event.preventDefault()
        this.finishPairing(null)
      }
      return
    }
    if (event.key === 'Tab') this.trapFocus(event)
  }

  private readonly stopKeyPropagation = (event: KeyboardEvent): void => {
    event.stopPropagation()
  }

  private trapFocus(event: KeyboardEvent): void {
    const focusable = [...this.modal.querySelectorAll<HTMLElement>('input:not([disabled]), button:not([disabled])')]
    const first = focusable[0]
    const last = focusable.at(-1)
    if (!first || !last) return

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }
}
