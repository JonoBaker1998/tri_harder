import { useState } from 'react'

export default function Unlock({ error, missing, unlock }: { error?: string; missing?: boolean; unlock: (pass: string, remember: boolean) => void }) {
  const [pass, setPass] = useState('')
  const [remember, setRemember] = useState(true)
  if (missing) return <div className="center"><div><h1>tri_harder</h1><p className="muted">{error}</p></div></div>
  return (
    <div className="center">
      <form className="card stack" style={{ width: 'min(360px, 100%)' }} onSubmit={(e) => { e.preventDefault(); if (pass) unlock(pass, remember) }}>
        <h1 style={{ margin: 0 }}>tri<span style={{ color: 'var(--accent)' }}>_harder</span></h1>
        <p className="muted small" style={{ margin: 0 }}>Your training data is encrypted. Enter the passphrase you used with <code>tri publish</code>.</p>
        <input style={{ width: "100%" }} type="password" autoFocus value={pass} onChange={(e) => setPass(e.target.value)} placeholder="Passphrase" aria-label="Passphrase" />
        <label className="row" style={{ color: 'var(--text)' }}><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember on this device</label>
        {error && <div className="error small">{error}</div>}
        <button className="primary" style={{ width: "100%" }} type="submit">Unlock</button>
      </form>
    </div>
  )
}
