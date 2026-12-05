'use client'

import { useState } from 'react'
import { supabase } from '../../lib/supabase'

export default function BoxscoreTestPage() {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)

  async function runTest() {
    setBusy(true)
    setResult(null)
    try {
      const { data, error } = await supabase.auth.getSession()
      if (error || !data?.session?.access_token) {
        setResult({ ok: false, error: 'Log eerst in op MijnOG op dezezelfde website en open daarna deze pagina opnieuw.' })
        return
      }
      const response = await fetch('/api/boxscore/test', {
        method: 'POST',
        cache: 'no-store',
        headers: { Authorization: 'Bearer ' + data.session.access_token },
        signal: AbortSignal.timeout(55000),
      })
      const dataResult = await response.json()
      setResult({ ...dataResult, routeHttpStatus: response.status })
    } catch {
      setResult({ ok: false, error: 'De test kon niet worden afgerond. Controleer de verbinding en probeer later opnieuw.' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <main style={{ maxWidth: 720, margin: '40px auto', padding: 24 }}>
      <h1>Boxscore verbindingstest</h1>
      <p>Alleen voor clubbeheerders. Test het wedstrijdschema en wedstrijd 203839 vanuit de MijnOG-server. Er worden geen statistieken opgeslagen of gewijzigd.</p>
      <p><a href="/">Terug naar MijnOG / inloggen</a></p>
      <button type="button" className="primary" disabled={busy} onClick={runTest}>
        {busy ? 'Verbinding testen...' : 'Test Boxscore'}
      </button>
      {result && (
        <section aria-live="polite">
          <h2>{result.ok ? 'Verbinding geslaagd' : 'Verbinding niet bevestigd'}</h2>
          <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{JSON.stringify(result, null, 2)}</pre>
        </section>
      )}
    </main>
  )
}
