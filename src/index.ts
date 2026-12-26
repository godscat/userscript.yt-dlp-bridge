import { BridgeApp } from './app'
import styles from './style.scss?inline'

function isTopFrame(): boolean {
  try {
    return window.top === window
  } catch {
    return false
  }
}

if (isTopFrame()) {
  GM_addStyle(styles)
  new BridgeApp().start()
}
