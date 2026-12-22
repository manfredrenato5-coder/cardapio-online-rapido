import { useEffect, useState } from 'react'

/** Executa uma gravação por vez e mostra o resultado em um aviso curto. */
export function useSave(reload: () => Promise<void>) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; bad?: boolean }>()
  useEffect(() => {
    if (!note || note.bad) return
    const t = setTimeout(() => setNote(undefined), 3000)
    return () => clearTimeout(t)
  }, [note])

  const warn = (text: string) => setNote({ text, bad: true })
  const tell = (text: string) => setNote({ text })
  const run = async (task: () => Promise<void>, done: string) => {
    if (busy) return false
    setBusy(true); setNote(undefined)
    try { await task() } catch { warn('Não deu para salvar. Confira sua internet e tente de novo.'); setBusy(false); return false }
    try { await reload(); setNote({ text: done }) } catch { setNote({ text: `${done} Atualize a página para ver.` }) }
    setBusy(false)
    return true
  }
  const toast = note && <div className={note.bad ? 'toast bad' : 'toast'} role={note.bad ? 'alert' : 'status'}>{note.text}</div>
  return { busy, run, warn, tell, toast }
}
