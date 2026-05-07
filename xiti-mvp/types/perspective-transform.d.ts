declare module 'perspective-transform' {
  class PerspT {
    coeffs: number[]
    coeffsInv: number[]
    constructor(srcPts: number[], dstPts: number[])
    transform(x: number, y: number): [number, number]
    transformInverse(x: number, y: number): [number, number]
  }
  export = PerspT
}
