import { BridgeError } from './errors'

/**
 * 把用户输入的接收端地址规范化为 origin + 可选路径前缀，去掉末尾斜杠。
 * 地址只负责连接，不承载站点级配置。
 */
export function normalizeEndpoint(raw: string): string {
  const trimmed = raw.trim()
  if (!trimmed) throw new BridgeError('请填写接收端地址')

  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(trimmed)
  let url: URL
  try {
    url = new URL(hasScheme ? trimmed : `http://${trimmed}`)
  } catch {
    throw new BridgeError('接收端地址格式不正确')
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new BridgeError('接收端地址必须使用 http:// 或 https://')
  if (url.username || url.password) throw new BridgeError('接收端地址不能包含用户名或密码')
  if (url.search || url.hash) throw new BridgeError('接收端地址不能包含查询参数或片段')

  const path = url.pathname.replace(/\/+$/, '')
  return `${url.origin}${path}`
}
