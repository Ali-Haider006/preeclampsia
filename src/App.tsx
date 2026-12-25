import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { assess, emptyVisit, gestationText, timingAdvice } from './engine/guidelines'
import type { Level, VisitInput } from './engine/guidelines'
import { ESTIMATE_LABEL, RACES, oneInText } from './engine/estimate'
import { SAMPLES } from './samples'
import type { Outcome } from './samples'
import { supabase } from './lib/supabase'
import { errText, fetchCases, patchCase, sendFeedback, upsertCase } from './lib/store'

interface Entry {
  id?: string
  form: VisitInput
  ga: number | null
  result: Level
  secs: number | null
  aspirin: boolean
  outcome: Outcome
}

const LABEL: Record<Level, string> = { up: 'Increased risk', review: 'Review', none: 'No increased risk found' }
const OUTCOMES: Array<[Outcome, string]> = [['pending', 'Pending'], ['none', 'No preeclampsia'], ['term', 'Term preeclampsia'], ['preterm', 'Preterm preeclampsia']]

type TextKey = 'pid' | 'age' | 'weight' | 'height' | 'gaw' | 'gad' | 's1' | 'd1' | 's2' | 'd2' | 'utpi' | 'fmf' | 'prevga' | 'intyears' | 'mapmom' | 'utpimom' | 'plgfmom'
type FlagKey = 'nulli' | 'prevhtn' | 'prevgh' | 'interval' | 'famhx' | 'famsis' | 'multi' | 'chtn' | 'ckd' | 'autoimm' | 'diab' | 'ivf'

const HISTORY: Array<[FlagKey, string]> = [
  ['nulli', 'First pregnancy'],
  ['prevhtn', 'Preeclampsia in a previous pregnancy'],
  ['prevgh', 'Other high BP in a previous pregnancy'],
  ['interval', '10+ years since last pregnancy'],
  ['famhx', 'Mother had preeclampsia'],
  ['famsis', 'Sister had preeclampsia'],
  ['ivf', 'Conceived by IVF'],
  ['multi', 'Twins or more'],
  ['chtn', 'Chronic hypertension'],
  ['ckd', 'Chronic kidney disease'],
  ['autoimm', 'Lupus or antiphospholipid syndrome'],
  ['diab', 'Type 1 or type 2 diabetes'],
]

const toEntry = (form: VisitInput, secs: number | null, aspirin: boolean, outcome: Outcome): Entry => {
  const r = assess(form)
  return { form, ga: r.ga, result: r.overall, secs, aspirin, outcome }
}
const sampleEntries = (): Entry[] => SAMPLES.map((s) => toEntry(s.form, s.secs, s.aspirin, s.outcome))
const fmtSecs = (s: number | null) => (s === null ? '' : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`)

export default function App() {
  const [form, setForm] = useState<VisitInput>(SAMPLES[1].form)
  const [patients, setPatients] = useState<Entry[]>(sampleEntries)
  const [msg, setMsg] = useState('')
  const startedAt = useRef<number | null>(null)
  const seq = useRef(4)
  const [user, setUser] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [authMsg, setAuthMsg] = useState('')
  const [feedback, setFeedback] = useState('')
  const [feedbackMsg, setFeedbackMsg] = useState('')

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user.email ?? null))
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUser(session?.user.email ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    let live = true
    if (!user) {
      setPatients(sampleEntries())
      return
    }
    fetchCases()
      .then((rows) => { if (live) setPatients(rows.map((row) => ({ ...toEntry({ ...emptyVisit, ...row.input }, row.secs, row.aspirin, row.outcome), id: row.id }))) })
      .catch((err) => { if (live) setMsg(errText(err)) })
    return () => { live = false }
  }, [user])

  const sendLink = async (e: FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    const address = email.trim()
    setAuthMsg('Sending the link.')
    const { error } = await supabase.auth.signInWithOtp({ email: address, options: { emailRedirectTo: window.location.origin } })
    setAuthMsg(error ? `Could not send the link: ${error.message}` : `Check ${address} for a sign-in link.`)
  }
  const signOut = async () => {
    if (supabase) await supabase.auth.signOut()
    setAuthMsg('')
  }
  const submitFeedback = async (e: FormEvent) => {
    e.preventDefault()
    const body = feedback.trim()
    if (!body) return
    try {
      await sendFeedback(body)
      setFeedback('')
      setFeedbackMsg('Feedback sent. Thank you.')
    } catch (err) {
      setFeedbackMsg(`Could not send: ${errText(err)}`)
    }
  }
  const change = (i: number, patch: Partial<Pick<Entry, 'aspirin' | 'outcome'>>) => {
    const target = patients[i]
    setPatients((ps) => ps.map((q, j) => (j === i ? { ...q, ...patch } : q)))
    if (user && target.id) patchCase(target.id, patch).catch((err) => setMsg(`Could not save the change: ${errText(err)}`))
  }
  const r = useMemo(() => assess(form), [form])

  const touch = () => {
    if (startedAt.current === null) startedAt.current = Date.now()
    setMsg('')
  }
  const setText = (k: TextKey, v: string) => { touch(); setForm((f) => ({ ...f, [k]: v })) }
  const setFlag = (k: FlagKey, v: boolean) => { touch(); setForm((f) => ({ ...f, [k]: v })) }

  const field = (k: TextKey, label: string, opts: { mode?: 'numeric' | 'decimal' | 'text'; basis?: number } = {}) => (
    <div className="field" style={opts.basis ? { flexBasis: opts.basis } : undefined}>
      <label htmlFor={`f-${k}`}>{label}</label>
      <input id={`f-${k}`} type={opts.mode === 'text' ? 'text' : 'number'} inputMode={opts.mode ?? 'numeric'} step={opts.mode === 'decimal' ? '0.01' : undefined} value={form[k]} onChange={(e) => setText(k, e.target.value)} />
    </div>
  )

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const secs = startedAt.current === null ? null : Math.round((Date.now() - startedAt.current) / 1000)
    const existing = patients.find((p) => p.form.pid !== '' && p.form.pid === form.pid)
    const next: Entry = { ...toEntry(form, existing ? existing.secs : secs, existing?.aspirin ?? false, existing?.outcome ?? 'pending'), id: existing?.id }
    if (user) {
      if (form.pid.trim() === '') { setMsg('Add a study ID before saving.'); return }
      try {
        const row = await upsertCase({ study_id: form.pid, input: form, result: next.result, secs: next.secs, aspirin: next.aspirin, outcome: next.outcome })
        next.id = row.id
      } catch (err) {
        setMsg(`Could not save: ${errText(err)}`)
        return
      }
    }
    setPatients((ps) => (existing ? ps.map((p) => (p.form.pid === form.pid ? next : p)) : [...ps, next]))
    setMsg(existing ? `Updated ${form.pid}.` : `Saved${secs === null ? '' : ` in ${fmtSecs(secs)}`}.`)
    startedAt.current = null
  }
  const newPatient = () => {
    setForm({ ...emptyVisit, pid: `Demo-${String(seq.current++).padStart(3, '0')}` })
    startedAt.current = null
    setMsg('')
  }
  const copySummary = async () => {
    const text = [
      'Preeclampsia booking screen (research prototype)', `ID: ${form.pid}`, `Gestation: ${gestationText(r.ga)}`,
      `BMI: ${r.bmi ? r.bmi.toFixed(1) : 'not recorded'}, MAP: ${r.map ? `${r.map.toFixed(1)} mmHg` : 'not recorded'}`,
      `Result: ${LABEL[r.overall]}`, `NICE checklist: ${r.nice === 'up' ? 'positive' : 'negative'} (${r.high.length} high, ${r.moderate.length} moderate)`,
      `High: ${r.high.join('; ') || 'none'}`, `Moderate: ${r.moderate.join('; ') || 'none'}`, `FMF risk (typed in): ${r.fmf ? `1 in ${r.fmf}` : 'not entered'}`,
      `Model estimate, preterm preeclampsia: ${r.est.n37 === null ? 'not calculated' : `${oneInText(r.est.n37)} from ${r.est.used.join(', ')}`}`,
      `(${ESTIMATE_LABEL}.)`,
    ].join('\n')
    try { await navigator.clipboard.writeText(text); setMsg('Summary copied.') } catch { setMsg('Copy was blocked by the browser.') }
  }

  const riskName = r.riskSource === 'model' ? 'The experimental model estimate' : 'The FMF risk'
  const riskLower = `${riskName.charAt(0).toLowerCase()}${riskName.slice(1)}`
  const why = {
    up: r.sogp === 'up' ? `${riskName} is at or above the 1 in 100 cut-off.` : 'Positive on the checklist. A risk that includes blood pressure is needed to complete the SOGP pathway.',
    review: `The checklist is positive but ${riskLower} is below the cut-off. The two methods disagree.`,
    none: r.sogp === 'wait' ? 'Nothing found on the checklist. No risk that includes blood pressure has been entered.' : `Negative on the checklist, and ${riskLower} is below the cut-off.`,
  }[r.overall]
  const riskText = r.riskSource === 'model' ? oneInText(r.risk) : `1 in ${r.fmf}`
  const parous = !form.nulli
  const inWindow = r.ga !== null && r.ga >= 77 && r.ga < 98
  const flagged = patients.filter((p) => p.result !== 'none').length
  const onAspirin = patients.filter((p) => p.aspirin).length

  return (
    <>
      <div className="banner">Research prototype. All patients are fictional. Not for clinical use.</div>
      <div className="wrap">
        <header className="top">
          <h1>Preeclampsia booking screen</h1>
          <p>Enter history and blood pressure at the first antenatal visit. The result shows what the NICE checklist and the Pakistan SOGP 2022 guideline say for this woman, with an experimental risk estimate from the published competing-risks model.</p>
        </header>
        {supabase && (
          <section className="card account">
            {user ? (
              <>
                <span>Signed in as <b>{user}</b>. Your test cases are saved to your account.</span>
                <button className="btn" type="button" onClick={signOut}>Sign out</button>
              </>
            ) : (
              <>
                <span>Sign in to keep your test cases between visits.</span>
                <form onSubmit={sendLink}>
                  <label htmlFor="a-email" className="hint" style={{ margin: 0 }}>Email</label>
                  <input id="a-email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                  <button className="btn primary" type="submit">Email me a sign-in link</button>
                </form>
              </>
            )}
            {authMsg && <span className="hint" role="status" style={{ margin: 0, flexBasis: '100%' }}>{authMsg}</span>}
          </section>
        )}
        <div className="grid">
          <form className="card" onSubmit={save} autoComplete="off">
            <h2>This visit</h2>
            <fieldset>
              <legend>Patient</legend>
              <div className="row">
                {field('pid', 'Study ID (made up)', { mode: 'text', basis: 130 })}
                {field('age', 'Age (years)')}
                {field('weight', 'Weight (kg)', { mode: 'decimal' })}
                {field('height', 'Height (cm)')}
                {field('gaw', 'Gestation (weeks)')}
                {field('gad', '+ days')}
                <div className="field" style={{ flexBasis: 170 }}>
                  <label htmlFor="f-race">Racial origin</label>
                  <select id="f-race" value={form.race} onChange={(e) => { touch(); setForm((f) => ({ ...f, race: e.target.value })) }}>
                    {RACES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                  </select>
                </div>
              </div>
              <div className="derived">
                <span>BMI <b className="num">{r.bmi ? r.bmi.toFixed(1) : ''}</b></span>
                <span>{r.ga === null ? '' : inWindow ? 'In the 11 to 14 week window' : 'Outside the 11 to 14 week window'}</span>
              </div>
            </fieldset>
            <fieldset>
              <legend>History: tap all that apply</legend>
              <div className="chips">
                {HISTORY.map(([k, label]) => (
                  <label className="chip" key={k}>
                    <input type="checkbox" id={`f-${k}`} checked={form[k]} onChange={(e) => setFlag(k, e.target.checked)} />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
              {parous && (
                <>
                  <div className="row" style={{ marginTop: 10 }}>
                    {field('prevga', 'Gestation at last delivery (weeks)', { basis: 200 })}
                    {!form.prevhtn && field('intyears', 'Years from last delivery to this conception', { mode: 'decimal', basis: 240 })}
                  </div>
                  <p className="hint">Needed for the model estimate. Count only deliveries at 24 weeks or later; if there were none, tap First pregnancy.</p>
                </>
              )}
            </fieldset>
            <fieldset>
              <legend>Blood pressure (mmHg)</legend>
              <div className="row">
                {field('s1', 'Reading 1 systolic')}
                {field('d1', 'Reading 1 diastolic')}
                {field('s2', 'Reading 2 systolic')}
                {field('d2', 'Reading 2 diastolic')}
              </div>
              <div className="derived"><span>Mean arterial pressure <b className="num">{r.map ? `${r.map.toFixed(1)} mmHg` : ''}</b></span></div>
            </fieldset>
            <fieldset>
              <legend>Optional, if available</legend>
              <div className="row">
                {field('mapmom', 'MAP MoM', { mode: 'decimal' })}
                {field('utpimom', 'Uterine artery PI MoM', { mode: 'decimal', basis: 150 })}
                {field('plgfmom', 'PlGF MoM', { mode: 'decimal' })}
              </div>
              <p className="hint">Enter MoM values only if your ultrasound or laboratory system reports them. This prototype cannot yet convert mmHg or raw PI to MoM, so the blood pressure above is not part of the estimate.</p>
              <div className="row">
                {field('utpi', 'Uterine artery PI (mean, raw)', { mode: 'decimal', basis: 170 })}
                {field('fmf', 'FMF risk of preterm preeclampsia: 1 in', { basis: 190 })}
              </div>
              <p className="hint">If you have run this woman through the current calculator at <a href="https://fetalmedicine.org">fetalmedicine.org</a> (Calculators, then Preeclampsia), enter its result here. It takes precedence over the built-in estimate.</p>
            </fieldset>
            <div className="actions">
              <button className="btn primary" type="submit">Save to follow-up list</button>
              <button className="btn" type="button" onClick={copySummary}>Copy summary</button>
              <button className="btn" type="button" onClick={newPatient}>New patient</button>
              <span className="hint" role="status" style={{ alignSelf: 'center', margin: 0 }}>{msg}</span>
            </div>
          </form>

          <section className="card result" aria-live="polite">
            <h2>Result</h2>
            <div className={`verdict ${r.overall}`}>
              <h3>{LABEL[r.overall]}</h3>
              <p>{why}</p>
              {r.missing.length > 0 && <p>Still missing: {r.missing.join(', ')}.</p>}
            </div>
            <div className="rule">
              <header><h4>NICE risk-factor checklist</h4><span className={`pill ${r.nice}`}>{r.nice === 'up' ? 'Positive' : 'Negative'}</span></header>
              {r.high.length > 0 && <><p className="says"><b>High-risk factors ({r.high.length})</b></p><ul>{r.high.map((x) => <li key={x}>{x}</li>)}</ul></>}
              {r.moderate.length > 0 && <><p className="says"><b>Moderate-risk factors ({r.moderate.length})</b></p><ul>{r.moderate.map((x) => <li key={x}>{x}</li>)}</ul></>}
              {r.high.length + r.moderate.length === 0 && <p className="says">No risk factors recorded.</p>}
              <p className="says">Rule: 1 or more high, or 2 or more moderate. {r.nice === 'up' ? <b>NICE advises aspirin 75 to 150 mg daily from 12 weeks until birth.</b> : 'NICE does not advise aspirin on these factors.'}</p>
            </div>
            <div className="rule">
              <header><h4>Published model estimate</h4><span className="pill wait">Experimental</span></header>
              {r.est.blocked && <p className="says">{r.est.blocked}</p>}
              {!r.est.blocked && r.est.n37 === null && <p className="says">Still needed: {r.est.needs.join(', ')}.</p>}
              {r.est.n37 !== null && (
                <>
                  <p className="says">Delivery with preeclampsia before 37 weeks: <b className="num">{oneInText(r.est.n37)}</b></p>
                  <p className="says">Before 34 weeks: <b className="num">{oneInText(r.est.n34)}</b>. Before 32 weeks: <b className="num">{oneInText(r.est.n32)}</b>.</p>
                  <p className="says">Calculated from {r.est.used.join(', ')}.{!r.est.includesMap && ' Blood pressure is not included, so this figure is not compared with the SOGP cut-off.'}</p>
                </>
              )}
              {r.est.notes.map((n) => <p className="says" key={n}>{n}</p>)}
              <p className="src" style={{ marginTop: 6 }}>{ESTIMATE_LABEL}. Competing-risks model, Wright et al. 2015 and 2020.</p>
            </div>
            <div className="rule">
              <header><h4>SOGP 2022 pathway (Pakistan)</h4><span className={`pill ${r.sogp}`}>{{ up: 'High risk', none: 'Below cut-off', wait: 'Needs a risk with blood pressure' }[r.sogp]}</span></header>
              {r.sogp === 'wait' && <p className="says">SOGP asks for a risk from maternal factors plus mean arterial pressure at least, with a cut-off of 1 in 100. {r.map && <>Mean arterial pressure is <b className="num">{r.map.toFixed(1)} mmHg</b>. </>}Enter a MAP MoM or the FMF calculator result to finish this step.</p>}
              {r.sogp === 'up' && <p className="says">{riskName} <b className="num">{riskText}</b> is at or above 1 in 100. <b>SOGP advises aspirin 150 mg at bedtime, started before 16 weeks and continued to 36 weeks, and calcium 1 g daily from week 16.</b></p>}
              {r.sogp === 'none' && <p className="says">{riskName} <b className="num">{riskText}</b> is below the 1 in 100 cut-off. SOGP does not advise aspirin on this result.</p>}
            </div>
            <div className="rule">
              <header><h4>Timing</h4></header>
              <p className="says">{timingAdvice(r.ga)}</p>
            </div>
            <p className="src">Rules from <a href="https://www.nice.org.uk/guidance/NG133/chapter/Recommendations">NICE NG133</a> and the <a href="https://pafmj.org/PAFMJ/article/download/8600/4133/74193">SOGP Hypertensive Disorders in Pregnancy Guidelines 2022</a>. The clinician decides; check contraindications before any prescription.</p>
          </section>
        </div>

        <section className="card list">
          <div className="head">
            <h2>Follow-up list</h2>
            <div className="tally"><span><b>{patients.length}</b> screened</span><span><b>{flagged}</b> flagged</span><span><b>{onAspirin}</b> on aspirin</span></div>
          </div>
          <div className="scroll">
            <table>
              <thead><tr><th>Study ID</th><th>Gestation</th><th>Result</th><th>Time to screen</th><th>Aspirin started</th><th>Outcome at delivery</th></tr></thead>
              <tbody>
                {patients.map((p, i) => (
                  <tr key={`${p.form.pid}-${i}`}>
                    <td><button type="button" className="linkbtn" onClick={() => { setForm(p.form); startedAt.current = null; setMsg(''); window.scrollTo({ top: 0 }) }}>{p.form.pid || 'No ID'}</button></td>
                    <td className="num">{gestationText(p.ga)}</td>
                    <td><span className={`pill ${p.result}`}>{LABEL[p.result]}</span></td>
                    <td className="num">{fmtSecs(p.secs)}</td>
                    <td><button type="button" className={`btn${p.aspirin ? ' on' : ''}`} aria-pressed={p.aspirin} onClick={() => change(i, { aspirin: !p.aspirin })}>{p.aspirin ? 'Yes' : 'No'}</button></td>
                    <td>
                      <select aria-label={`Outcome for ${p.form.pid}`} value={p.outcome} onChange={(e) => change(i, { outcome: e.target.value as Outcome })}>
                        {OUTCOMES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {user
            ? <p className="sample">Saved to your account. Enter fictional patients only: never a real name, hospital number or other identifying detail.</p>
            : <p className="sample">Demo-001 to Demo-003 are invented examples, and their FMF risk values are illustrative, not calculator output. Entries are kept only while this page is open.</p>}
        </section>

        {supabase && (
          <section className="card feedback">
            <h2>Feedback</h2>
            {user ? (
              <form onSubmit={submitFeedback}>
                <label htmlFor="fb-body" className="hint" style={{ margin: '0 0 6px', display: 'block' }}>What is wrong, missing or slow? Do not include patient details.</label>
                <textarea id="fb-body" maxLength={4000} value={feedback} onChange={(e) => { setFeedback(e.target.value); setFeedbackMsg('') }} />
                <div className="actions">
                  <button className="btn primary" type="submit">Send feedback</button>
                  <span className="hint" role="status" style={{ alignSelf: 'center', margin: 0 }}>{feedbackMsg}</span>
                </div>
              </form>
            ) : (
              <p className="says">Sign in above to send feedback.</p>
            )}
          </section>
        )}
      </div>
    </>
  )
}
