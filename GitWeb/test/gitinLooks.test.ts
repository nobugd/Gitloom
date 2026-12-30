import { SHAPES } from '@meowsora/bloub-core'
import { MATERIALS } from '@meowsora/bloub-core/player'
import { expect, it } from 'vitest'
import { GITIN_LOOKS, GITIN_MATERIALS } from '../src/shared/settings'

it('后端允许选择全部经典造型及当前版本的 Bloub 造型和材质', () => {
  expect(GITIN_LOOKS).toEqual(['glass', 'pearl', 'white', ...SHAPES.map((shape) => shape.id)])
  expect(GITIN_MATERIALS).toEqual(MATERIALS)
})
