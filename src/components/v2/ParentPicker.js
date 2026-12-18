'use client'

import { useState } from 'react'

export default function ParentPicker({ label, record, parentKey, options, onSave }) {
  const [status, setStatus] = useState('')
  return <details className="v2-chooser">
    <summary>{label}</summary>
    <form className="v2-period-form" onSubmit={async event => {
      event.preventDefault()
      const parent = new FormData(event.currentTarget).get('parent') || null
      setStatus('Saving…')
      try {
        await onSave(parent)
        setStatus('Saved')
      } catch (error) {
        setStatus(error.message || 'Could not save the parent')
      }
    }}>
      <label>Parent <select name="parent" defaultValue={record[parentKey] || ''}>
        <option value="">Top level</option>
        {options.map(option => <option key={option.id} value={option.id}>{option.title}</option>)}
      </select></label>
      <button className="v2-link-button" disabled={status === 'Saving…'}>Save parent</button>
      <small role="status">{status}</small>
    </form>
  </details>
}
