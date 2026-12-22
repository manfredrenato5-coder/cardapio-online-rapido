const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const brl = (cents: number) => fmt.format(cents / 100)

/** "45", "45,9", "45.90" e "1.045,90" viram centavos. Devolve null se não for um preço válido. */
export function parsePrice(text: string): number | null {
  let t = text.replace(/R\$|\s/g, '')
  if (t.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null
  const cents = Math.round(Number(t) * 100)
  return cents >= 1 && cents <= 9_999_999 ? cents : null
}
