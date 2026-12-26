import type { PairPayload, SubmitPayload } from './protocol'
import type { PairingResult, SubmitResult } from './types'
import { normalizeEndpoint } from './endpoint'
import { BridgeError } from './errors'
import { errorFromResponse, parseEnvelope, requestBridge } from './http'
import { BRIDGE_PATHS, PROTOCOL_VERSION } from './protocol'
import { createToken, getClientName, getOrCreateClientId, savePairing } from './state'

export async function pairReceiver(endpointInput: string, code: string): Promise<PairingResult> {
  const endpoint = normalizeEndpoint(endpointInput)
  const token = createToken()
  const payload: PairPayload = {
    protocolVersion: PROTOCOL_VERSION,
    code,
    token,
    client: {
      id: getOrCreateClientId(),
      name: getClientName(),
    },
  }

  const response = await requestBridge({
    endpoint,
    path: BRIDGE_PATHS.pair,
    body: payload,
  })
  if (response.status < 200 || response.status >= 300) throw errorFromResponse(response.status, response.text)

  const envelope = parseEnvelope(response.text)
  if (envelope?.ok === false) throw new BridgeError(envelope.error?.message || envelope.message || '配对失败', { status: response.status, code: envelope.error?.code })

  savePairing(endpoint, token)
  return {
    endpoint,
    token,
    message: envelope?.message || '配对成功',
  }
}

export async function submitToReceiver(endpoint: string, token: string, payload: SubmitPayload): Promise<SubmitResult> {
  const response = await requestBridge({
    endpoint,
    path: BRIDGE_PATHS.submit,
    token,
    body: payload,
  })
  if (response.status < 200 || response.status >= 300) throw errorFromResponse(response.status, response.text)

  const envelope = parseEnvelope(response.text)
  if (envelope?.ok === false) throw new BridgeError(envelope.error?.message || envelope.message || '接收端拒绝了请求', { status: response.status, code: envelope.error?.code })

  return {
    message: envelope?.message || '已发送到 yt-dlp',
    taskId: envelope?.taskId,
  }
}
