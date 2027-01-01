interface Downloads { save(f: { filename: string; data: Blob | string }): Promise<unknown> }

/** Hands a file to the person: through the host when the page runs inside Claude, else as an ordinary download. */
export async function saveFile(filename: string, data: Blob): Promise<'saved' | 'declined'> {
  const host = (window as { claude?: { use?: (n: string) => Promise<Downloads | null> } }).claude
  const downloads = await host?.use?.('downloads').catch(() => null)
  if (downloads) {
    try { await downloads.save({ filename, data }); return 'saved' }
    catch (e) { if (/declin|denied|cancel/i.test(`${(e as { code?: string }).code ?? ''} ${(e as Error).message ?? ''}`)) return 'declined'; throw e }
  }
  // Inside Claude an ordinary download is blocked without a word, so report it instead.
  if (host?.use) throw new Error('downloads unavailable')
  const url = URL.createObjectURL(data), a = document.createElement('a')
  a.href = url; a.download = filename
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
  return 'saved'
}

/** A file name every system accepts. */
export const fileName = (...parts: string[]) => parts.filter(Boolean).join('-').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss')
  .replace(/[^a-zA-Z0-9.]+/g, '-').replace(/-+\./g, '.').replace(/^-+|-+$/g, '').toLowerCase()
