import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { Check, CircleHelp, RotateCcw, Send, Timer } from 'lucide-react'
import SudokuGrid from '../components/SudokuGrid.jsx'
import NumberPad from '../components/NumberPad.jsx'
import Modal from '../components/Modal.jsx'
import Notes from '../components/Notes.jsx'
import { api } from '../api.js'
import { useAuth } from '../auth.jsx'
import { createSaver } from '../saver.js'
import { conflicts, formatTime, setCell } from '../sudoku.js'
import './Play.css'

// Edits made after the session expired, kept so "Log in again" can bring them back.
const UNSAVED = 'sg.unsaved'
const stash = (id, grid, elapsed) => sessionStorage.setItem(UNSAVED, JSON.stringify({ id, grid, elapsed }))

function ago(t, now) {
  const s = Math.max(0, Math.round((now - t) / 1000))
  return s < 5 ? 'just now' : `${s} s ago`
}

export default function Play() {
  const { id } = useParams()
  const { user, ready } = useAuth()
  const location = useLocation()

  const [puzzle, setPuzzle] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [grid, setGrid] = useState('')
  const [selected, setSelected] = useState(null)
  const [serverWrong, setServerWrong] = useState(new Set())
  const [elapsed, setElapsed] = useState(0)
  const [attempt, setAttempt] = useState(null) // member only
  const [member, setMember] = useState(false) // fixed at load: a lost session must not reset the board
  const [solved, setSolved] = useState(false)
  const [shake, setShake] = useState(false)
  const [message, setMessage] = useState(null)
  const [save, setSave] = useState({ state: 'idle', at: 0 })
  const [help, setHelp] = useState(false)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())

  const refs = useRef({ grid: '', elapsed: 0, attempt: null, creating: null, expired: false, loadedFor: null })
  refs.current.grid = grid
  refs.current.elapsed = elapsed
  refs.current.attempt = attempt

  const saver = useMemo(
    () =>
      createSaver(async () => {
        const r = refs.current
        if (!r.attempt) return
        setSave((s) => ({ ...s, state: 'saving' }))
        try {
          const a = await api(`/puzzles/${r.attempt.puzzle_id}/attempts/${r.attempt.id}`, {
            method: 'PATCH',
            body: { current_state: r.grid, elapsed_seconds: r.elapsed },
          })
          refs.current.attempt = a
          setSave({ state: 'saved', at: Date.now() })
        } catch (e) {
          if (e.status === 401) {
            refs.current.expired = true
            stash(id, r.grid, r.elapsed)
          }
          setSave((s) => ({ ...s, state: e.status === 401 ? 'expired' : 'error' }))
          throw e
        }
      }),
    [id],
  )

  // ---------- load ----------
  const userId = user?.id
  useEffect(() => {
    if (!ready || refs.current.loadedFor === id) return
    let live = true
    ;(async () => {
      try {
        const p = await api(`/puzzles/${id}`)
        let list = []
        if (userId) list = await api(`/puzzles/${id}/attempts`)
        if (!live) return
        const mine = list.filter((a) => a.user_id === userId).sort((a, b) => b.id - a.id)
        const open = mine.find((a) => !a.is_solved)
        const last = open ?? mine[0] ?? null
        const kept = JSON.parse(sessionStorage.getItem(UNSAVED) ?? 'null')
        sessionStorage.removeItem(UNSAVED)
        const restore = open && kept?.id === id ? kept : null
        refs.current.loadedFor = id
        setPuzzle(p)
        setMember(!!userId)
        setAttempt(last)
        setGrid(restore ? restore.grid : last ? last.current_state : p.givens)
        setElapsed(restore ? restore.elapsed : last ? last.elapsed_seconds : 0)
        setSolved(!!last?.is_solved)
        setServerWrong(new Set())
        setMessage(last?.is_solved ? { kind: 'ok', text: 'You solved this puzzle. Play it again to beat your time.' } : null)
        setSave({ state: last && !last.is_solved ? 'saved' : 'idle', at: Date.now() })
        if (restore) {
          refs.current.grid = restore.grid
          refs.current.elapsed = restore.elapsed
          refs.current.attempt = open
          saver.schedule(true)
        }
      } catch (e) {
        if (live) setLoadError(e)
      }
    })()
    return () => {
      live = false
    }
  }, [id, ready, userId, saver])

  // the session ended elsewhere (notes, another request): keep the board, stop saving
  useEffect(() => {
    if (member && ready && !userId && !refs.current.expired) {
      refs.current.expired = true
      saver.cancel()
      stash(id, refs.current.grid, refs.current.elapsed)
      setSave((s) => ({ ...s, state: 'expired' }))
    }
  }, [member, ready, userId, saver, id])

  useEffect(() => () => { saver.flush().catch(() => {}) }, [saver])

  // ---------- timer ----------
  const running = !!puzzle && !solved
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => {
      setNow(Date.now())
      if (document.visibilityState === 'visible') setElapsed((s) => s + 1)
    }, 1000)
    return () => clearInterval(t)
  }, [running])

  // ---------- input ----------
  async function ensureAttempt() {
    if (refs.current.attempt) return refs.current.attempt
    refs.current.creating ??= api(`/puzzles/${id}/attempts`, { method: 'POST' })
      .then((a) => {
        refs.current.attempt = a
        setAttempt(a)
        return a
      })
      .finally(() => (refs.current.creating = null))
    return refs.current.creating
  }

  async function input(d) {
    if (selected == null || solved || !puzzle) return
    const next = setCell(grid, puzzle.givens, selected, d)
    if (next === grid) return
    setGrid(next)
    refs.current.grid = next
    setServerWrong(new Set())
    setMessage(null)
    if (!member) return
    if (refs.current.expired) return stash(id, next, refs.current.elapsed)
    try {
      await ensureAttempt()
      saver.schedule(true)
    } catch (e) {
      setSave((s) => ({ ...s, state: e.status === 401 ? 'expired' : 'error' }))
    }
  }

  function fail(text) {
    setMessage({ kind: 'bad', text })
    setShake(true)
    setTimeout(() => setShake(false), 450)
  }

  function win(text) {
    setSolved(true)
    setSelected(null)
    setMessage({ kind: 'ok', text })
  }

  async function check() {
    setBusy(true)
    try {
      const r = await api(`/puzzles/${id}/check`, { method: 'POST', body: { grid } })
      setServerWrong(new Set(r.wrong_cells))
      if (r.solved) win(`Solved in ${formatTime(elapsed)}. Log in next time to keep your record.`)
      else if (r.wrong_cells.length) fail(`${r.wrong_cells.length} ${r.wrong_cells.length === 1 ? 'digit is' : 'digits are'} wrong. They are marked black.`)
      else setMessage({ kind: 'info', text: `No mistakes so far. ${81 - grid.replaceAll('0', '').length} cells are still empty.` })
    } catch (e) {
      setMessage({ kind: 'bad', text: e.message })
    } finally {
      setBusy(false)
    }
  }

  async function submit() {
    if (!refs.current.attempt) return setMessage({ kind: 'info', text: 'Enter some digits first.' })
    setBusy(true)
    try {
      saver.schedule(true) // include the current time
      await saver.flush()
      const a = refs.current.attempt
      const done = await api(`/puzzles/${a.puzzle_id}/attempts/${a.id}/submit`, { method: 'POST' })
      setAttempt(done)
      win(`Solved in ${formatTime(done.elapsed_seconds)}. Your time is saved to your profile.`)
    } catch (e) {
      if (e.status === 422) fail(`Not solved yet: ${String(e.detail).replace(/^Solution incorrect \((.*)\)$/, '$1')}.`)
      else if (e.status !== 401) setMessage({ kind: 'bad', text: e.message })
    } finally {
      setBusy(false)
    }
  }

  async function playAgain() {
    setBusy(true)
    try {
      const a = await api(`/puzzles/${id}/attempts`, { method: 'POST' })
      setAttempt(a)
      setGrid(a.current_state)
      setElapsed(0)
      setSolved(false)
      setMessage(null)
      setSave({ state: 'saved', at: Date.now() })
    } catch (e) {
      setMessage({ kind: 'bad', text: e.message })
    } finally {
      setBusy(false)
    }
  }

  // ---------- render ----------
  const wrong = useMemo(() => {
    const s = conflicts(grid)
    for (const i of serverWrong) s.add(i)
    return s
  }, [grid, serverWrong])

  if (loadError) {
    return (
      <section className="page empty">
        <h1>{loadError.status === 404 ? 'This puzzle does not exist' : 'The puzzle did not load'}</h1>
        <p style={{ margin: '0 auto 1.5em' }}>{loadError.status === 404 ? 'It may have been deleted.' : 'Check that the API is running, then reload the page.'}</p>
        <Link className="btn" to="/puzzles">Go to puzzles</Link>
      </section>
    )
  }
  if (!puzzle) return <section className="page"><div className="skeleton" style={{ minHeight: 420 }} /></section>

  const filled = grid.replaceAll('0', '').length
  const saveText = {
    idle: member ? 'Your first digit starts a saved attempt' : null,
    saving: 'Saving',
    saved: `Saved ${ago(save.at, now)}`,
    error: 'Not saved. Your next change will try again.',
    expired: null,
  }[save.state]

  return (
    <section className="page play">
      <div className="play-head">
        <div>
          <h1>{puzzle.title}</h1>
          <div className="row">
            <span className={`pill ${puzzle.difficulty}`}>{puzzle.difficulty}</span>
            <span className="stat"><Timer size={18} aria-hidden /> <span aria-label="Time">{formatTime(elapsed)}</span></span>
            <span className="stat">{filled} of 81 filled</span>
          </div>
        </div>
        <button className="icon-btn help-btn" onClick={() => setHelp(true)} aria-label="How to play" title="How to play"><CircleHelp size={22} /></button>
      </div>

      <div className="play-layout">
        <SudokuGrid
          givens={puzzle.givens}
          grid={grid}
          wrong={wrong}
          selected={selected}
          onSelect={setSelected}
          onInput={input}
          readOnly={solved}
          solved={solved}
          shake={shake}
        />

        <div className="play-panel">
          <NumberPad onInput={input} disabled={solved} />
          <div className="action-row">
            {solved ? (
              member ? <button className="btn" onClick={playAgain} disabled={busy}><RotateCcw size={18} aria-hidden /> Play again</button>
              : <Link className="btn" to="/puzzles">Choose another puzzle</Link>
            ) : member ? (
              <button className="btn" onClick={submit} disabled={busy || save.state === 'expired'}><Send size={18} aria-hidden /> Submit solution</button>
            ) : (
              <button className="btn" onClick={check} disabled={busy}><Check size={18} aria-hidden /> Check my grid</button>
            )}
          </div>
          {message && <p className={`msg ${message.kind}`} role="status">{message.text}</p>}
          {save.state === 'expired' ? (
            <p className="msg bad" role="alert">Your session has expired. Your board is still here, but it is not saved. <Link to="/login" state={{ from: location.pathname }}>Log in again</Link>.</p>
          ) : (
            saveText && <p className="muted save-status" aria-live="polite">{saveText}</p>
          )}
          {!member && !solved && <p className="muted">You are not logged in, so your progress is lost when you leave this page. <Link to="/login">Log in</Link> to save it.</p>}
          {member && attempt && <Notes puzzleId={attempt.puzzle_id} attemptId={attempt.id} currentUserId={userId} />}
        </div>
      </div>

      <Modal open={help} onClose={() => setHelp(false)} title="How to play">
        <img className="help-img" src="/how-to-play.svg" alt="One row, one column and one 3 by 3 box, each with the digits 1 to 9 once" width="300" height="300" />
        <ul className="help-list">
          <li>Fill every row, column and 3 by 3 box with the digits 1 to 9. Each digit appears once in each.</li>
          <li>Bold digits are given and stay fixed. Your digits are green.</li>
          <li>Select a cell, then type a digit or use the number pad. Arrow keys move the selection, Backspace erases.</li>
          <li>A digit that repeats in its row, column or box turns black.</li>
        </ul>
        <div className="modal-actions"><button className="btn" onClick={() => setHelp(false)}>Start playing</button></div>
      </Modal>
    </section>
  )
}
