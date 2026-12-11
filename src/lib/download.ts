/** Saves a fetched file in the browser (nothing is stored on the server). */
export function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The file name from a Content-Disposition header, or the fallback. */
export function filenameFrom(response: Response, fallback: string) {
  const m = /filename="?([^";]+)"?/i.exec(response.headers.get('Content-Disposition') ?? '')
  return m?.[1] ?? fallback
}
