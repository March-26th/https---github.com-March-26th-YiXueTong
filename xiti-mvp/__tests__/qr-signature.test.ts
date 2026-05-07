import { describe, it, expect, beforeEach, vi } from 'vitest'

const MOCK_SECRET = 'test-secret-key-for-unit-tests-32bytes'

vi.stubEnv('ANSWER_SHEET_QR_SIGNING_SECRET', MOCK_SECRET)
vi.stubEnv('ANSWER_SHEET_SECRET', MOCK_SECRET)

import { computeSignature, verifyPayload, createSignedPayload, encodePayload, decodePayload } from '@/lib/answer-sheet/qr'

describe('QR payload 签名校验', () => {
  it('合法 payload 通过校验', () => {
    const payload = createSignedPayload(1, 'paper-123', 'layout-456', 'hash-abc')
    const result = verifyPayload(payload)
    expect(result.valid).toBe(true)
  })

  it('篡改 layoutHash 被拒', () => {
    const payload = createSignedPayload(1, 'paper-123', 'layout-456', 'hash-abc')
    payload.layoutHash = 'tampered-hash'
    const result = verifyPayload(payload)
    expect(result.valid).toBe(false)
    expect(result.reason).toContain('签名校验失败')
  })

  it('篡改 paperId 被拒', () => {
    const payload = createSignedPayload(1, 'paper-123', 'layout-456', 'hash-abc')
    payload.paperId = 'tampered-paper'
    const result = verifyPayload(payload)
    expect(result.valid).toBe(false)
  })

  it('篡改 sig 被拒', () => {
    const payload = createSignedPayload(1, 'paper-123', 'layout-456', 'hash-abc')
    payload.sig = '0000000000000000'
    const result = verifyPayload(payload)
    expect(result.valid).toBe(false)
  })

  it('字段缺失被拒', () => {
    const payload = { v: 1, paperId: 'p1', layoutId: '', layoutHash: '', sig: '' }
    const result = verifyPayload(payload as any)
    expect(result.valid).toBe(false)
    expect(result.reason).toContain('字段缺失')
  })

  it('encode/decode 往返一致', () => {
    const payload = createSignedPayload(1, 'paper-123', 'layout-456', 'hash-abc')
    const encoded = encodePayload(payload)
    const decoded = decodePayload(encoded)
    expect(decoded).toEqual(payload)
  })

  it('签名可复现', () => {
    const sig1 = computeSignature(1, 'paper-123', 'layout-456', 'hash-abc')
    const sig2 = computeSignature(1, 'paper-123', 'layout-456', 'hash-abc')
    expect(sig1).toBe(sig2)
  })

  it('不同参数产生不同签名', () => {
    const sig1 = computeSignature(1, 'paper-123', 'layout-456', 'hash-abc')
    const sig2 = computeSignature(1, 'paper-123', 'layout-456', 'hash-different')
    expect(sig1).not.toBe(sig2)
  })
})
