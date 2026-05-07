import cv from '@techstark/opencv-js'
import { ANSWER_SHEET_CONSTANTS } from './constants'

const { page, cornerMarker: cm } = ANSWER_SHEET_CONSTANTS
const MARKER_SIZE_MM = cm.sizeMm
const MARKER_OFFSET_MM = cm.offsetMm

export interface Point {
  x: number
  y: number
}

let cvReady = false
let cvInitPromise: Promise<void> | null = null

async function ensureCvReady(): Promise<void> {
  if (cvReady) return
  if (cvInitPromise) return cvInitPromise

  cvInitPromise = new Promise<void>((resolve, reject) => {
    if (typeof cv.Mat === 'function') {
      cvReady = true
      resolve()
      return
    }

    if (typeof cv.onRuntimeInitialized === 'function' || cv.onRuntimeInitialized === undefined) {
      const timeout = setTimeout(() => {
        if (typeof cv.Mat === 'function') {
          cvReady = true
          resolve()
          return
        }
        reject(new Error('OpenCV.js initialization timeout (30s)'))
      }, 30000)
      const origOnInit = cv.onRuntimeInitialized
      cv.onRuntimeInitialized = () => {
        clearTimeout(timeout)
        origOnInit?.()
        cvReady = true
        resolve()
      }
    } else {
      reject(new Error('OpenCV.js not available'))
    }
  })

  return cvInitPromise
}

interface Candidate {
  cx: number
  cy: number
  area: number
  aspectRatio: number
  solidity: number
}

function tryDetectWithThreshold(
  gray: any,
  imgW: number,
  imgH: number,
  useAdaptive: boolean,
): { corners: [Point, Point, Point, Point] } | null {
  const mats: any[] = []

  try {
    const blurred = new cv.Mat()
    mats.push(blurred)
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0)

    const binary = new cv.Mat()
    mats.push(binary)
    if (useAdaptive) {
      cv.adaptiveThreshold(
        blurred, binary, 255,
        cv.ADAPTIVE_THRESH_GAUSSIAN_C,
        cv.THRESH_BINARY_INV,
        31, 10,
      )
    } else {
      cv.threshold(blurred, binary, 0, 255, cv.THRESH_BINARY_INV + cv.THRESH_OTSU)
    }

    const kernel = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3))
    mats.push(kernel)
    const morphed = new cv.Mat()
    mats.push(morphed)
    cv.morphologyEx(binary, morphed, cv.MORPH_CLOSE, kernel)
    cv.morphologyEx(morphed, morphed, cv.MORPH_OPEN, kernel)

    const contours = new cv.MatVector()
    const hierarchy = new cv.Mat()
    mats.push(contours)
    mats.push(hierarchy)
    cv.findContours(morphed, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE)

    const expectedArea = (MARKER_SIZE_MM / page.widthMm * imgW) * (MARKER_SIZE_MM / page.heightMm * imgH)
    const minArea = expectedArea * 0.3
    const maxArea = expectedArea * 4.0

    const candidates: Candidate[] = []

    for (let i = 0; i < contours.size(); i++) {
      const contour = contours.get(i)
      const area = cv.contourArea(contour)
      if (area < minArea || area > maxArea) continue

      const rect = cv.boundingRect(contour)
      const aspectRatio = rect.width / rect.height
      if (aspectRatio < 0.75 || aspectRatio > 1.33) continue

      const solidity = area / (rect.width * rect.height)
      if (solidity < 0.85) continue

      candidates.push({
        cx: rect.x + rect.width / 2,
        cy: rect.y + rect.height / 2,
        area,
        aspectRatio,
        solidity,
      })
    }

    console.log(
      `[contour-detect] ${useAdaptive ? 'Adaptive' : 'Otsu'}: ` +
      `contours=${contours.size()}, candidates=${candidates.length}`
    )

    if (candidates.length < 4) return null

    return findBestRectangle(candidates, imgW, imgH)
  } finally {
    for (const m of mats) {
      try { m.delete() } catch {}
    }
  }
}

function dist(a: Point, b: Point): number {
  return Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2)
}

function findBestRectangle(
  candidates: Candidate[],
  imgW: number,
  imgH: number,
): { corners: [Point, Point, Point, Point] } | null {
  const marginX = imgW * 0.3
  const marginY = imgH * 0.3

  const tlCandidates = candidates.filter(c => c.cx < marginX && c.cy < marginY)
  const trCandidates = candidates.filter(c => c.cx > imgW - marginX && c.cy < marginY)
  const blCandidates = candidates.filter(c => c.cx < marginX && c.cy > imgH - marginY)
  const brCandidates = candidates.filter(c => c.cx > imgW - marginX && c.cy > imgH - marginY)

  console.log(
    `[contour-detect] Corner zones: TL=${tlCandidates.length} TR=${trCandidates.length} BL=${blCandidates.length} BR=${brCandidates.length}`
  )

  if (!tlCandidates.length || !trCandidates.length || !blCandidates.length || !brCandidates.length) {
    return findBestRectangleGlobal(candidates, imgW, imgH)
  }

  const scored: { tl: Candidate; tr: Candidate; bl: Candidate; br: Candidate; score: number }[] = []

  for (const tl of tlCandidates) {
    for (const tr of trCandidates) {
      for (const bl of blCandidates) {
        for (const br of brCandidates) {
          const score = rectangleScore(tl, tr, bl, br, imgW, imgH)
          if (score > 0) scored.push({ tl, tr, bl, br, score })
        }
      }
    }
  }

  if (!scored.length) return null

  scored.sort((a, b) => b.score - a.score)
  const best = scored[0]

  return {
    corners: [
      { x: Math.round(best.tl.cx), y: Math.round(best.tl.cy) },
      { x: Math.round(best.tr.cx), y: Math.round(best.tr.cy) },
      { x: Math.round(best.bl.cx), y: Math.round(best.bl.cy) },
      { x: Math.round(best.br.cx), y: Math.round(best.br.cy) },
    ],
  }
}

function findBestRectangleGlobal(
  candidates: Candidate[],
  imgW: number,
  imgH: number,
): { corners: [Point, Point, Point, Point] } | null {
  if (candidates.length > 30) return null

  const scored: { indices: [number, number, number, number]; score: number }[] = []

  for (let i = 0; i < candidates.length - 3; i++) {
    for (let j = i + 1; j < candidates.length - 2; j++) {
      for (let k = j + 1; k < candidates.length - 1; k++) {
        for (let l = k + 1; l < candidates.length; l++) {
          const pts = [candidates[i], candidates[j], candidates[k], candidates[l]]
          const sorted = [...pts].sort((a, b) => (a.cx + a.cy) - (b.cx + b.cy))
          const score = rectangleScore(sorted[0], sorted[1], sorted[2], sorted[3], imgW, imgH)
          if (score > 0) scored.push({ indices: [i, j, k, l], score })
        }
      }
    }
  }

  if (!scored.length) return null

  scored.sort((a, b) => b.score - a.score)
  const [i, j, k, l] = scored[0].indices
  const pts = [candidates[i], candidates[j], candidates[k], candidates[l]]
  const sorted = [...pts].sort((a, b) => (a.cx + a.cy) - (b.cx + b.cy))

  const tl = sorted[0]
  const mid1 = sorted[1]
  const mid2 = sorted[2]
  const br = sorted[3]
  const tr = (mid1.cx - mid1.cy) > (mid2.cx - mid2.cy) ? mid1 : mid2
  const bl = (mid1.cx - mid1.cy) > (mid2.cx - mid2.cy) ? mid2 : mid1

  return {
    corners: [
      { x: Math.round(tl.cx), y: Math.round(tl.cy) },
      { x: Math.round(tr.cx), y: Math.round(tr.cy) },
      { x: Math.round(bl.cx), y: Math.round(bl.cy) },
      { x: Math.round(br.cx), y: Math.round(br.cy) },
    ],
  }
}

function rectangleScore(
  tl: Candidate, tr: Candidate, bl: Candidate, br: Candidate,
  imgW: number, imgH: number,
): number {
  const topW = dist({ x: tl.cx, y: tl.cy }, { x: tr.cx, y: tr.cy })
  const bottomW = dist({ x: bl.cx, y: bl.cy }, { x: br.cx, y: br.cy })
  const leftH = dist({ x: tl.cx, y: tl.cy }, { x: bl.cx, y: bl.cy })
  const rightH = dist({ x: tr.cx, y: tr.cy }, { x: br.cx, y: br.cy })
  const diag1 = dist({ x: tl.cx, y: tl.cy }, { x: br.cx, y: br.cy })
  const diag2 = dist({ x: tr.cx, y: tr.cy }, { x: bl.cx, y: bl.cy })

  const sideRatio1 = Math.min(topW, bottomW) / Math.max(topW, bottomW)
  const sideRatio2 = Math.min(leftH, rightH) / Math.max(leftH, rightH)
  const diagRatio = Math.min(diag1, diag2) / Math.max(diag1, diag2)

  if (sideRatio1 < 0.6 || sideRatio2 < 0.6 || diagRatio < 0.6) return 0

  const avgW = (topW + bottomW) / 2
  const avgH = (leftH + rightH) / 2
  if (avgW / imgW < 0.4 || avgH / imgH < 0.4) return 0

  const areaSimilarity = Math.min(tl.area, tr.area, bl.area, br.area) /
    Math.max(tl.area, tr.area, bl.area, br.area)

  return sideRatio1 * sideRatio2 * diagRatio * areaSimilarity * (avgW / imgW) * (avgH / imgH)
}

export async function detectCorners(
  rawData: Uint8Array,
  imgW: number,
  imgH: number,
  channels: number,
): Promise<{ corners: [Point, Point, Point, Point] } | null> {
  try {
    await ensureCvReady()
  } catch (initErr) {
    console.error('[contour-detect] OpenCV init failed:', initErr)
    return null
  }

  const mats: any[] = []

  try {
    let srcType: number
    if (channels === 1) srcType = cv.CV_8UC1
    else if (channels === 3) srcType = cv.CV_8UC3
    else srcType = cv.CV_8UC4

    const src = new cv.Mat(imgH, imgW, srcType)
    src.data.set(rawData)
    mats.push(src)

    const gray = new cv.Mat()
    mats.push(gray)
    if (channels === 1) {
      src.copyTo(gray)
    } else if (channels === 3) {
      cv.cvtColor(src, gray, cv.COLOR_RGB2GRAY)
    } else {
      cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY)
    }

    const result = tryDetectWithThreshold(gray, imgW, imgH, false)
    if (result) return result

    const result2 = tryDetectWithThreshold(gray, imgW, imgH, true)
    if (result2) return result2

    return null
  } catch (err) {
    console.error('[contour-detect] Error:', err)
    return null
  } finally {
    for (const m of mats) {
      try { m.delete() } catch {}
    }
  }
}

export function expectedCornersPx(imgW: number, imgH: number): [Point, Point, Point, Point] {
  const tl = {
    x: Math.round((MARKER_OFFSET_MM + MARKER_SIZE_MM / 2) * imgW / page.widthMm),
    y: Math.round((MARKER_OFFSET_MM + MARKER_SIZE_MM / 2) * imgH / page.heightMm),
  }
  const tr = {
    x: Math.round((page.widthMm - MARKER_OFFSET_MM - MARKER_SIZE_MM / 2) * imgW / page.widthMm),
    y: Math.round((MARKER_OFFSET_MM + MARKER_SIZE_MM / 2) * imgH / page.heightMm),
  }
  const bl = {
    x: Math.round((MARKER_OFFSET_MM + MARKER_SIZE_MM / 2) * imgW / page.widthMm),
    y: Math.round((page.heightMm - MARKER_OFFSET_MM - MARKER_SIZE_MM / 2) * imgH / page.heightMm),
  }
  const br = {
    x: Math.round((page.widthMm - MARKER_OFFSET_MM - MARKER_SIZE_MM / 2) * imgW / page.widthMm),
    y: Math.round((page.heightMm - MARKER_OFFSET_MM - MARKER_SIZE_MM / 2) * imgH / page.heightMm),
  }
  return [tl, tr, bl, br]
}
