import { ArrowLeft, ArrowRight, ArrowUpRight, ChevronLeft, ChevronRight, Code2, Download, ExternalLink, Move, Orbit, RotateCcw, Sparkles, Terminal, Zap } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import { PageFrame } from './pages'
import { sphereRelease } from './sphere-release'

type SphereTab = 'overview' | 'updates' | 'faq'
const sphereTabs: SphereTab[] = ['overview', 'updates', 'faq']
const downloadWarning = 'Use at your own risk. We have not independently verified that Sphere is safe or virus-free.'

function currentTab(): SphereTab {
  if (typeof window === 'undefined') return 'overview'
  return window.location.hash === '#updates' ? 'updates' : window.location.hash === '#faq' ? 'faq' : 'overview'
}

function confirmDownload(event: MouseEvent<HTMLAnchorElement>) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button > 0) return
  if (!window.confirm(`${downloadWarning}\n\nDo you want to continue to the download?`)) event.preventDefault()
}

const stars = [
  [8, 18, 3], [18, 70, 2], [28, 13, 2], [39, 80, 3], [53, 10, 2],
  [67, 77, 3], [76, 19, 2], [88, 64, 3], [93, 33, 2], [12, 42, 2],
  [34, 34, 2], [62, 54, 2], [82, 87, 2], [47, 61, 2], [72, 45, 2],
]

const galleryImages = [
  { file: 'm1.png', width: 973, height: 636, title: 'Home / Light', alt: 'Sphere home screen in light mode with welcome information, client details, and recent updates' },
  { file: 'm2.png', width: 986, height: 629, title: 'Home / Dark', alt: 'Sphere home screen in dark mode with the same welcome information and an underwater theme' },
  { file: 'm3.png', width: 988, height: 632, title: 'Clients', alt: 'Sphere Clients page showing an attached Roblox client and recent games' },
  { file: 'm4.png', width: 988, height: 626, title: 'Accounts', alt: 'Sphere Accounts page showing an account and options to add, open, or remove accounts' },
  { file: 'm5.png', width: 992, height: 640, title: 'Script hub', alt: 'Sphere Script hub showing search, game filters, and a list of scripts to save or open' },
]

type GalleryTilt = { x: number; y: number }
type GalleryDrag = { id: number; x: number; y: number; tilt: GalleryTilt }
const galleryTilt = { x: 0, y: 0 }
const clampTilt = (value: number) => Math.max(-18, Math.min(18, value))

export function SphereImageGallery() {
  const [selected, setSelected] = useState(0)
  const [tilt, setTilt] = useState<GalleryTilt>(galleryTilt)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<GalleryDrag | null>(null)
  const image = galleryImages[selected]
  const previous = galleryImages[(selected + galleryImages.length - 1) % galleryImages.length]
  const next = galleryImages[(selected + 1) % galleryImages.length]

  const selectImage = (index: number) => {
    setSelected((index + galleryImages.length) % galleryImages.length)
    setTilt(galleryTilt)
  }

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary || drag.current) return
    event.currentTarget.focus()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, tilt }
    setDragging(true)
  }

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current
    if (!start || start.id !== event.pointerId) return
    setTilt({
      x: clampTilt(start.tilt.x - (event.clientY - start.y) * .18),
      y: clampTilt(start.tilt.y + (event.clientX - start.x) * .18),
    })
  }

  const stopDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id !== event.pointerId) return
    drag.current = null
    setDragging(false)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }

  const handleGalleryKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Home' || event.key === 'Escape') {
      event.preventDefault()
      setTilt(galleryTilt)
    } else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      setTilt((current) => ({
        x: clampTilt(current.x + (event.key === 'ArrowUp' ? 3 : event.key === 'ArrowDown' ? -3 : 0)),
        y: clampTilt(current.y + (event.key === 'ArrowLeft' ? -3 : event.key === 'ArrowRight' ? 3 : 0)),
      }))
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      event.preventDefault()
      selectImage(selected + (event.key === 'PageDown' ? 1 : -1))
    }
  }

  return (
    <div className="sphere-gallery">
      <div className="sphere-gallery-stage" tabIndex={0} role="group" aria-label="Interactive 3D Sphere screenshots" aria-describedby="sphere-gallery-help" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag} onKeyDown={handleGalleryKey} style={{ '--sphere-tilt-x': `${tilt.x}deg`, '--sphere-tilt-y': `${tilt.y}deg` } as CSSProperties} data-dragging={dragging}>
        <div className="sphere-gallery-grid" aria-hidden="true" />
        <div className="sphere-gallery-scene">
          <div className="sphere-gallery-side sphere-gallery-side-previous" aria-hidden="true"><img src={`/exeimages/${previous.file}`} alt="" width={previous.width} height={previous.height} loading="lazy" draggable={false} /></div>
          <div className="sphere-gallery-side sphere-gallery-side-next" aria-hidden="true"><img src={`/exeimages/${next.file}`} alt="" width={next.width} height={next.height} loading="lazy" draggable={false} /></div>
          <figure className="sphere-gallery-main"><img src={`/exeimages/${image.file}`} alt={image.alt} width={image.width} height={image.height} loading="lazy" draggable={false} /></figure>
        </div>
      </div>
      <div className="sphere-gallery-toolbar">
        <button type="button" aria-label="Previous screenshot" onClick={() => selectImage(selected - 1)}><ChevronLeft size={19} /></button>
        <p aria-live="polite" aria-atomic="true"><strong>{image.title}</strong><span>{String(selected + 1).padStart(2, '0')} / {String(galleryImages.length).padStart(2, '0')}</span></p>
        <button type="button" aria-label="Next screenshot" onClick={() => selectImage(selected + 1)}><ChevronRight size={19} /></button>
        <button className="sphere-gallery-reset" type="button" onClick={() => setTilt(galleryTilt)} aria-label="Reset image angle"><RotateCcw size={16} /><span>Reset angle</span></button>
      </div>
      <div className="sphere-gallery-thumbnails" role="group" aria-label="Choose a screenshot">
        {galleryImages.map((item, index) => <button key={item.file} type="button" aria-label={`View ${item.title}`} aria-pressed={selected === index} onClick={() => selectImage(index)}><img src={`/exeimages/${item.file}`} alt="" width={item.width} height={item.height} loading="lazy" draggable={false} /><span>{String(index + 1).padStart(2, '0')}</span></button>)}
      </div>
      <p className="sphere-gallery-help" id="sphere-gallery-help"><Move size={15} /> Drag to tilt. Use arrow keys when focused, Home or Escape to reset, and Page Up / Page Down to change images.</p>
    </div>
  )
}

export function SphereExecutorPage() {
  const [tab, setTab] = useState<SphereTab>(currentTab)
  const downloadAvailable = sphereRelease.downloadAvailable && Boolean(sphereRelease.downloadUrl)

  useEffect(() => {
    const syncTab = () => setTab(currentTab())
    window.addEventListener('hashchange', syncTab)
    return () => window.removeEventListener('hashchange', syncTab)
  }, [])

  const handleTabKey = (event: KeyboardEvent<HTMLAnchorElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    event.preventDefault()
    const index = sphereTabs.indexOf(tab)
    const nextTab = event.key === 'Home' ? 'overview' : event.key === 'End' ? 'faq' : sphereTabs[(index + (event.key === 'ArrowRight' ? 1 : sphereTabs.length - 1)) % sphereTabs.length]
    const nextLink = document.getElementById(`sphere-tab-${nextTab}`)
    nextLink?.focus()
    nextLink?.click()
  }

  return (
    <PageFrame current="sphere">
      <section className="sphere-page" aria-labelledby="sphere-title">
        <a className="back-link sphere-back" href="/home"><ArrowLeft size={15} /> Back to library</a>

        <div className="sphere-hero">
          <div className="sphere-stars" aria-hidden="true">
            {stars.map(([left, top, size], index) => <i key={index} style={{ left: `${left}%`, top: `${top}%`, '--star-size': `${size}px`, '--star-delay': `${index * -.43}s` } as CSSProperties} />)}
          </div>

          <div className="sphere-copy">
            <div className="sphere-kicker"><span><Sparkles size={15} /></span> A NEW WAY TO EXECUTE <i /> BY SCRIPTSFOREXE</div>
            <h1 id="sphere-title">Meet <span>Sphere.</span></h1>
            <p className="sphere-coming">Current version <span>{sphereRelease.version}</span></p>
            <p className="sphere-description">Our own executor, with a Python interface powered by <strong>WeAreDevsAPI</strong>, built around a simple idea: make the tools you use feel as good as the things you create.</p>
            <div className="sphere-actions" id="sphere-download">
              {downloadAvailable ? <a className="sphere-primary" href={sphereRelease.downloadUrl} download="Sphere.exe" aria-describedby="sphere-download-status sphere-download-warning" onClick={confirmDownload}><Download size={18} /> Download latest release <ArrowRight size={17} /></a> : <button className="sphere-primary" type="button" disabled aria-describedby="sphere-download-status sphere-download-warning"><Download size={18} /> Download latest release <ArrowRight size={17} /></button>}
              <a className="sphere-secondary" href="#sphere-preview" onClick={() => setTab('overview')}><Terminal size={18} /> Explore the preview <ArrowRight size={17} /></a>
              <a className="sphere-secondary" href="/executors">Browse executors <ArrowUpRight size={17} /></a>
              <a className="sphere-secondary" href="#faq" onClick={() => setTab('faq')}>Is Sphere safe? Read the FAQ <ArrowRight size={17} /></a>
            </div>
            <p className="sphere-availability" id="sphere-download-status"><span /> {downloadAvailable ? 'Latest release available for Windows.' : 'Download not available yet.'}</p>
            <p className="sphere-download-warning" id="sphere-download-warning">{downloadWarning}</p>
          </div>

          <div className="sphere-visual" aria-hidden="true">
            <div className="sphere-halo" />
            <div className="sphere-grid" />
            <div className="sphere-orbit sphere-orbit-one"><i /></div>
            <div className="sphere-orbit sphere-orbit-two"><i /></div>
            <div className="sphere-orbit sphere-orbit-three" />
            <div className="sphere-core"><img src="/assets/sphere%20executor%20icon.png" alt="" width="230" height="230" fetchPriority="high" /></div>
            <div className="sphere-float sphere-float-python"><Code2 size={18} /><span><b>Python</b><small>MAIN INTERFACE</small></span></div>
            <div className="sphere-float sphere-float-api"><Zap size={18} /><span><b>WeAreDevsAPI</b><small>UNDER THE HOOD</small></span></div>
            <span className="sphere-coordinate sphere-coordinate-top">01 / SPHERE</span>
            <span className="sphere-coordinate sphere-coordinate-bottom">BUILT TO GO BEYOND.</span>
          </div>
        </div>

        <nav className="sphere-tabs" aria-label="Sphere sections">
          <div role="tablist" aria-label="Sphere information">
            <a id="sphere-tab-overview" href="#overview" role="tab" aria-selected={tab === 'overview'} aria-controls="overview" tabIndex={tab === 'overview' ? 0 : -1} onClick={() => setTab('overview')} onKeyDown={handleTabKey}>Overview</a>
            <a id="sphere-tab-updates" href="#updates" role="tab" aria-selected={tab === 'updates'} aria-controls="updates" tabIndex={tab === 'updates' ? 0 : -1} onClick={() => setTab('updates')} onKeyDown={handleTabKey}>Updates</a>
            <a id="sphere-tab-faq" href="#faq" role="tab" aria-selected={tab === 'faq'} aria-controls="faq" tabIndex={tab === 'faq' ? 0 : -1} onClick={() => setTab('faq')} onKeyDown={handleTabKey}>FAQ</a>
          </div>
        </nav>

        <div id="overview" role="tabpanel" aria-labelledby="sphere-tab-overview" hidden={tab !== 'overview'} tabIndex={0}>
        <section className="sphere-features" aria-label="What powers Sphere">
          <article><span className="sphere-feature-icon"><Code2 size={21} /></span><div><h2>Python at the core.</h2><p>A Python-based main interface, designed to keep things clear and familiar.</p></div><span className="sphere-feature-number">01</span></article>
          <article><span className="sphere-feature-icon"><Zap size={21} /></span><div><h2>Powered by WeAreDevsAPI.</h2><p>Built around WeAreDevsAPI for the executor functionality.</p></div><span className="sphere-feature-number">02</span></article>
          <article><span className="sphere-feature-icon"><Orbit size={21} /></span><div><h2>Built for the curious.</h2><p>Get the latest release from this official page.</p></div><span className="sphere-feature-number">03</span></article>
        </section>

        <section className="sphere-preview" id="sphere-preview" aria-labelledby="sphere-preview-title">
          <div className="sphere-preview-copy">
            <p className="sphere-section-kicker"><span /> BEHIND THE SCENES <i /> 01</p>
            <h2 id="sphere-preview-title">A little <span>space</span> for big ideas.</h2>
            <p>Take a look around Sphere: explore the home screen, clients, accounts, and script hub in an interactive 3D gallery. Drag a screenshot to move it around and make it yours.</p>
            <p className="sphere-preview-note"><Sparkles size={16} /> Screenshots of Sphere; not a live session.</p>
          </div>
          <SphereImageGallery />
        </section>
        </div>

        <section className="sphere-updates" id="updates" role="tabpanel" aria-labelledby="sphere-tab-updates" hidden={tab !== 'updates'} tabIndex={0}>
          <p className="sphere-section-kicker"><span /> RELEASE HISTORY</p>
          <h2>Sphere updates</h2>
          <p>Follow the latest Sphere release and check for changes here.</p>
          <article>
            <div className="sphere-update-heading"><h3>{sphereRelease.version}</h3><span>Current version</span></div>
            {sphereRelease.notes.length ? <ul>{sphereRelease.notes.map((note) => <li key={note}>{note}</li>)}</ul> : <p>No release notes have been provided for this version yet.</p>}
          </article>
        </section>

        <section className="sphere-faq" id="faq" role="tabpanel" aria-labelledby="sphere-tab-faq" hidden={tab !== 'faq'} tabIndex={0}>
          <p className="sphere-section-kicker"><span /> FREQUENTLY ASKED QUESTIONS</p>
          <h2>Sphere FAQ</h2>
          <article>
            <h3>Is Sphere safe? Why does VirusTotal flag it?</h3>
            <p>VirusTotal reports detections from multiple security vendors. Some may flag executors because of how they operate; this can be the natural behavior of an executor, not necessarily malware. A flag alone does not prove that a file is harmful, but it also does not prove that it is safe.</p>
            <p>We have not independently verified that Sphere is safe or virus-free. If you choose to use it, download only from the official link on this page when available, and don’t disable your antivirus or security protections just to run it.</p>
            <p><strong>Use at your own risk.</strong></p>
          </article>
        </section>

        <div className="sphere-footer"><span><Orbit size={18} /> Made for the curious.</span><a href="https://wearedevs.net/" target="_blank" rel="noreferrer">Learn about WeAreDevs <ExternalLink size={14} /></a></div>
      </section>
    </PageFrame>
  )
}
