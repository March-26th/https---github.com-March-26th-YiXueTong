import crypto from 'crypto'

export interface QrPayload {
  v: number
  paperId: string
  layoutId: string
  layoutHash: string
  sig: string
}

function getSigningSecret(): string {
  const secret = process.env.ANSWER_SHEET_QR_SIGNING_SECRET || process.env.ANSWER_SHEET_SECRET
  if (!secret) {
    throw new Error('ANSWER_SHEET_QR_SIGNING_SECRET 环境变量未配置')
  }
  return secret
}

export function computeSignature(v: number, paperId: string, layoutId: string, layoutHash: string): string {
  const secret = getSigningSecret()
  const message = `${v}.${paperId}.${layoutId}.${layoutHash}`
  return crypto.createHmac('sha256', secret).update(message).digest('hex')
}

export function encodePayload(payload: QrPayload): string {
  return Buffer.from(JSON.stringify(payload)).toString('base64url')
}

export function decodePayload(encoded: string): QrPayload {
  return JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as QrPayload
}

export function verifyPayload(payload: QrPayload): { valid: boolean; reason?: string } {
  if (!payload.v || !payload.paperId || !payload.layoutId || !payload.layoutHash || !payload.sig) {
    return { valid: false, reason: 'QR payload 字段缺失' }
  }

  const expectedSig = computeSignature(payload.v, payload.paperId, payload.layoutId, payload.layoutHash)
  const expectedBuf = Buffer.from(expectedSig, 'hex')
  const actualBuf = Buffer.from(payload.sig, 'hex')
  if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
    return { valid: false, reason: 'QR 签名校验失败' }
  }

  return { valid: true }
}

export function createSignedPayload(v: number, paperId: string, layoutId: string, layoutHash: string): QrPayload {
  const sig = computeSignature(v, paperId, layoutId, layoutHash)
  return { v, paperId, layoutId, layoutHash, sig }
}
