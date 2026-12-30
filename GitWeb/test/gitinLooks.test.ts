import { SHAPES } from '@meowsora/bloub-core'
import { MATERIALS } from '@meowsora/bloub-core/player'
import { describe, expect, it } from 'vitest'
import { GITIN_LOOKS, GITIN_MATERIALS } from '../src/shared/settings'
import { bloubBufferPixels, bloubCanvasSize, bloubQuirkAction } from '../src/renderer/src/components/BloubFace'

describe('Gitin looks and Bloub parity', () => {
  it('后端允许选择全部经典造型及当前版本的 Bloub 造型和材质', () => {
    expect(GITIN_LOOKS).toEqual(['glass', 'pearl', 'white', ...SHAPES.map((shape) => shape.id)])
    expect(GITIN_MATERIALS).toEqual(MATERIALS)
  })

  it('按材质补偿 Bloub 视口留白，使视觉直径与原生 52px Gitin 一致', () => {
    const baseSize = 52
    const flatCanvas = bloubCanvasSize(baseSize, 'flat')
    const plushCanvas = bloubCanvasSize(baseSize, 'plush')
    const stickerCanvas = bloubCanvasSize(baseSize, 'sticker')
    const matrixCanvas = bloubCanvasSize(baseSize, 'matrix')

    // VIEW_EXTENT = 3.05, reference diameter = 2.0 => body occupies 2 / 3.05 of canvas.
    expect((flatCanvas * 2) / 3.05).toBeCloseTo(baseSize, 0)
    // Plush shrinks internal body to 0.905 for fur fringe, so its canvas must be larger.
    expect(plushCanvas).toBeGreaterThan(flatCanvas)
    // Sticker expands outward with white stock border (~1.026), so its canvas is slightly tighter.
    expect(stickerCanvas).toBeLessThanOrEqual(flatCanvas)
    expect(matrixCanvas).toBeGreaterThan(flatCanvas)
  })

  it('渲染缓冲区线性跟随 size 且最低 2x 超采样，避免小尺寸缩微或入场缩放锁死模糊', () => {
    const baseSize = 52
    const flatCanvas = bloubCanvasSize(baseSize, 'flat')

    // 1x display still gets 2x supersampled buffer; 2x retina matches 2x; 3x caps at 3x.
    expect(bloubBufferPixels(flatCanvas, 52, baseSize, 1)).toBe(flatCanvas * 2)
    expect(bloubBufferPixels(flatCanvas, 52, baseSize, 2)).toBe(flatCanvas * 2)
    expect(bloubBufferPixels(flatCanvas, 52, baseSize, 3)).toBe(flatCanvas * 3)
    expect(bloubBufferPixels(flatCanvas, 52, baseSize, 4)).toBe(flatCanvas * 3)

    // Linear scaling across sizes (no quadratic size^2 / baseSize distortion).
    const at20 = bloubBufferPixels(flatCanvas, 20, baseSize, 2)
    const at96 = bloubBufferPixels(flatCanvas, 96, baseSize, 2)
    expect(at20).toBe(Math.round(((flatCanvas * 20) / baseSize) * 2))
    expect(at96).toBe(Math.round(((flatCanvas * 96) / baseSize) * 2))
  })

  it('将 Gitin 互动动作映射到 Bloub 原生动作', () => {
    expect(bloubQuirkAction('giggle')).toBe('laugh')
    expect(bloubQuirkAction('wink')).toBe('wink')
    expect(bloubQuirkAction('surprise')).toBe('startle')
    expect(bloubQuirkAction('pout')).toBe('shake')
  })
})
