import PerspT from 'perspective-transform'

export const WARP_OUTPUT_WIDTH = 1784
export const WARP_OUTPUT_HEIGHT = 2525

function bilinearSample(
  data: Uint8Array,
  imgW: number,
  imgH: number,
  channels: number,
  x: number,
  y: number,
): [number, number, number, number] {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const x1 = x0 + 1
  const y1 = y0 + 1

  const dx = x - x0
  const dy = y - y0

  const clampX0 = Math.max(0, Math.min(imgW - 1, x0))
  const clampY0 = Math.max(0, Math.min(imgH - 1, y0))
  const clampX1 = Math.max(0, Math.min(imgW - 1, x1))
  const clampY1 = Math.max(0, Math.min(imgH - 1, y1))

  const sample = (cx: number, cy: number, ch: number): number => {
    const idx = (cy * imgW + cx) * channels + ch
    return idx < data.length ? data[idx] : 0
  }

  const c: number[] = []
  for (let ch = 0; ch < channels; ch++) {
    const v00 = sample(clampX0, clampY0, ch)
    const v10 = sample(clampX1, clampY0, ch)
    const v01 = sample(clampX0, clampY1, ch)
    const v11 = sample(clampX1, clampY1, ch)
    const val = v00 * (1 - dx) * (1 - dy) + v10 * dx * (1 - dy) + v01 * (1 - dx) * dy + v11 * dx * dy
    c.push(Math.round(Math.max(0, Math.min(255, val))))
  }

  return [c[0] ?? 0, c[1] ?? 0, c[2] ?? 0, c[3] ?? 255]
}

export function applyPerspectiveWarp(
  rawData: Uint8Array,
  imgW: number,
  imgH: number,
  channels: number,
  homography: PerspT,
): Uint8Array {
  const outW = WARP_OUTPUT_WIDTH
  const outH = WARP_OUTPUT_HEIGHT

  const outData = new Uint8Array(outW * outH * channels)

  for (let y = 0; y < outH; y++) {
    for (let x = 0; x < outW; x++) {
      const [srcX, srcY] = homography.transformInverse(x, y)
      const [r, g, b, a] = bilinearSample(rawData, imgW, imgH, channels, srcX, srcY)
      const idx = (y * outW + x) * channels
      outData[idx] = r
      if (channels >= 2) outData[idx + 1] = g
      if (channels >= 3) outData[idx + 2] = b
      if (channels >= 4) outData[idx + 3] = a
    }
  }

  return outData
}

export function getWarpOutputDimensions(_imgW: number, _imgH: number): { width: number; height: number } {
  return { width: WARP_OUTPUT_WIDTH, height: WARP_OUTPUT_HEIGHT }
}
