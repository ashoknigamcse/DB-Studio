import { useState } from 'react'

/** "Type your password to confirm" gate for irreversible actions - sits on top of whatever confirm()/typed
 * dialog the caller already shows, as an actual human-check: proves the request comes from someone who
 * currently knows the account password, not just a stray click or an automated request riding an
 * authenticated session. A masked password input (unlike window.prompt, which shows the password in plain
 * text as it's typed) with its own inline error for a wrong password, so a mistake doesn't force the
 * caller to redo an earlier confirm step. */
export default function PasswordConfirmModal({
  title,
  message,
  onConfirm,
  onCancel,
}: {
  title: string
  message: string
  onConfirm: (password: string) => Promise<void>
  onCancel: () => void
}) {
  const [password, setPassword] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleConfirm() {
    setVerifying(true)
    setError(null)
    try {
      await onConfirm(password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed')
    } finally {
      setVerifying(false)
    }
  }

  return (
    <div className="password-confirm-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <div className="password-confirm-panel">
        <h3>{title}</h3>
        <p className="qb-muted">{message}</p>
        <input
          type="password"
          autoFocus
          placeholder="Your password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && password && !verifying) handleConfirm() }}
        />
        {error && <div className="error-text">{error}</div>}
        <div className="form-actions">
          <button onClick={handleConfirm} disabled={verifying || !password}>
            {verifying ? 'Verifying…' : 'Confirm'}
          </button>
          <button onClick={onCancel} disabled={verifying}>Cancel</button>
        </div>
      </div>
    </div>
  )
}
