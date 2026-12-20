import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Clipboard, Code2, LockKeyhole } from 'lucide-react'
import { obfuscateLua } from './lua-obfuscator'
import { PageFrame } from './pages'

export function ObfuscatorPage() {
  const [code, setCode] = useState('')
  const [generated, setGenerated] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState(false)

  const obfuscate = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!code.trim()) {
      setError(true)
      setStatus('Please paste some Lua code first.')
      return
    }
    setCode(obfuscateLua(code))
    setGenerated(true)
    setError(false)
    setStatus('Your encoded script is ready to copy.')
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setError(false)
      setStatus('Script copied to your clipboard.')
    } catch {
      setError(true)
      setStatus('Could not copy the script. Please select and copy it manually.')
    }
  }

  return (
    <PageFrame current="obfuscator">
      <section className="obfuscator-page">
        <a className="back-link" href="/home"><ArrowLeft size={15} /> Back to library</a>
        <header className="upload-page-heading">
          <div className="upload-page-mark"><LockKeyhole size={23} /></div>
          <div>
            <span className="standalone-eyebrow">CREATOR TOOLS</span>
            <h1>Lua obfuscator</h1>
            <p>Encode a Lua script in your browser and copy the result.</p>
          </div>
        </header>
        <form className="obfuscator-form" onSubmit={obfuscate}>
          <div className="obfuscator-editor-heading"><span><Code2 size={17} /> Lua source</span><small>Processed locally in your browser</small></div>
          <label className="obfuscator-label" htmlFor="obfuscator-code">Script code</label>
          <textarea id="obfuscator-code" className="obfuscator-editor" value={code} onChange={(event) => setCode(event.target.value)} placeholder="-- Paste your Lua script here..." spellCheck={false} />
          {status && <div className={error ? 'page-notice page-notice-error' : 'page-notice'} role={error ? 'alert' : 'status'}>{status}</div>}
          <div className="obfuscator-actions">
            <button className="page-primary-button" type="submit"><LockKeyhole size={15} /> Obfuscate script</button>
            {generated && <button className="page-secondary-button" type="button" onClick={copy}><Clipboard size={15} /> Copy script</button>}
          </div>
          <p className="obfuscator-disclaimer">This encoding is reversible, not encryption. The output requires an environment that supports <code>loadstring</code>.</p>
        </form>
      </section>
    </PageFrame>
  )
}
