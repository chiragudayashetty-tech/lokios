'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'

export default function DocumentAttachments({ userId, documentId }) {
  const [files, setFiles] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const folder = `${userId}/${documentId}`
  const bucket = () => createClient().storage.from('workspace-attachments')

  async function refresh() {
    const { data, error } = await bucket().list(folder)
    setError(error?.message || '')
    if (data) setFiles(data)
  }

  async function upload(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || busy) return
    setBusy(true)
    try {
      const name = file.name.replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 160)
      const { error } = await bucket().upload(`${folder}/${crypto.randomUUID()}-${name}`, file)
      if (error) setError(error.message)
      else await refresh()
    } finally {
      setBusy(false)
    }
  }

  async function download(file) {
    const { data, error } = await bucket().createSignedUrl(`${folder}/${file.name}`, 60, {
      download: file.name.slice(37),
    })
    if (error) setError(error.message)
    else window.location.assign(data.signedUrl)
  }

  return <details className="v2-chooser" onToggle={event => { if (event.currentTarget.open) refresh() }}>
    <summary>Attachments</summary>
    <input type="file" onChange={upload} disabled={busy} aria-label="Upload attachment" />
    {error && <p role="alert">{error}</p>}
    <ul>{files.map(file => <li key={file.id}>
      <button className="v2-link-button" onClick={() => download(file)}>{file.name.slice(37)}</button>
    </li>)}</ul>
  </details>
}
