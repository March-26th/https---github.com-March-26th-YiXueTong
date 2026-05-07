import PerspT from 'perspective-transform'
import type { Point } from './contour-detect'

export function computeHomography(
  src: [Point, Point, Point, Point],
  dst: [Point, Point, Point, Point],
): PerspT {
  const flatSrc = [src[0].x, src[0].y, src[1].x, src[1].y, src[2].x, src[2].y, src[3].x, src[3].y]
  const flatDst = [dst[0].x, dst[0].y, dst[1].x, dst[1].y, dst[2].x, dst[2].y, dst[3].x, dst[3].y]
  return new PerspT(flatSrc, flatDst)
}
