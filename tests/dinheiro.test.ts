import { expect, test } from 'vitest'
import { parsePrice } from '../src/dinheiro'

test.each([
  ['45', 4500], ['45,9', 4590], ['45,90', 4590], ['45.90', 4590], ['1.045,90', 104590],
  ['1.045', 104500], ['R$ 8,00', 800], ['0,29', 29], ['19,99', 1999],
])('%s vira %i centavos', (text, cents) => expect(parsePrice(text)).toBe(cents))

test.each(['', '0', '-5', 'abc', '4,5,6', '12,345', '100000,00'])('recusa "%s"', t => expect(parsePrice(t)).toBeNull())
