import { useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { assess, emptyVisit, gestationText, timingAdvice } from './engine/guidelines'
import type { Level, VisitInput } from './engine/guidelines'
import { SAMPLES } from './samples'
import type { Outcome } from './samples'

interface Entry {
  form: VisitInput
  ga: number | null
  result: Level
  secs: number | null
  aspirin: boolean
  outcome: Outcome
}

const LABEL: Record<Level, string> = { up: 'Increased risk', review: 'Review', none: 'No increased risk found' }
const OUTCOMES: Array<[Outcome, string]> = [['pending', 'Pending'], ['none', 'No preeclampsia'], ['term', 'Term preeclampsia'], ['preterm', 'Preterm preeclampsia']]

type TextKey = 'pid' | 'age' | 'weight' | 'height' | 'gaw' | 'gad' | 's1' | 'd1' | 's2' | 'd2' | 'utpi' | 'fmf'
type FlagKey = 'nulli' | 'prevhtn' | 'interval' | 'famhx' | 'multi' | 'chtn' | 'ckd' | 'autoimm' | 'diab'

const HISTORY: Array<[FlagKey, string]> = [
  ['nulli', 'First pregnancy'],
  ['prevhtn', 'High BP or preeclampsia in a previous pregnancy'],
  ['interval', '10+ years since last pregnancy'],
  ['famhx', 'Mother or sister had preeclampsia'],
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
const fmtSecs = (s: number | null) => (s === null ? '' : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`)

export default function App() {
  const [form, setForm] = useState<VisitInput>(SAMPLES[1].form)
  const [patients, setPatients] = useState<Entry[]>(() => SAMPLES.map((s) => toEntry(s.form, s.secs, s.aspirin, s.outcome)))
  const [msg, setMsg] = useState('')
  const startedAt = useRef<number | null>(null)
  const seq = useRef(4)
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

  const save = (e: FormEvent) => {
    e.preventDefault()
    const secs = startedAt.current === null ? null : Math.round((Date.now() - startedAt.current) / 1000)
    const i = patients.findIndex((p) => p.form.pid !== '' && p.form.pid === form.pid)
    if (i >= 0) {
      setPatients(patients.map((p, j) => (j === i ? toEntry(form, p.secs, p.aspirin, p.outcome) : p)))
      setMsg(`Updated ${form.pid}.`)
    } else {
      setPatients([...patients, toEntry(form, secs, false, 'pending')])
      setMsg(`Saved${secs === null ? '' : ` in ${fmtSecs(secs)}`}.`)
    }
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
      `High: ${r.high.join('; ') || 'none'}`, `Moderate: ${r.moderate.join('; ') || 'none'}`, `FMF risk: ${r.fmf ? `1 in ${r.fmf}` : 'not entered'}`,
    ].join('\n')
    try { await navigator.clipboard.writeText(text); setMsg('Summary copied.') } catch { setMsg('Copy was blocked by the browser.') }
  }

  const why = {
    up: r.sogp === 'up' ? 'FMF risk is at or above the 1 in 100 cut-off.' : 'Positive on the checklist. Enter the FMF risk to complete the SOGP pathway.',
    review: 'The checklist is positive but the FMF risk is below the cut-off. The two methods disagree.',
    none: r.sogp === 'wait' ? 'Nothing found on the checklist. The FMF risk has not been entered.' : 'Negative on the checklist and below the FMF cut-off.',
  }[r.overall]
  const inWindow = r.ga !== null && r.ga >= 77 && r.ga < 98
  const flagged = patients.filter((p) => p.result !== 'none').length
  const onAspirin = patients.filter((p) => p.aspirin).length

  return (
    <>
      <div className="banner">Research prototype. All patients are fictional. Not for clinical use.</div>
      <div className="wrap">
        <header className="top">
          <h1>Preeclampsia booking screen</h1>
          <p>Enter history and blood pressure at the first antenatal visit. The result shows what the NICE checklist and the Pakistan SOGP 2022 guideline say for this woman.</p>
        </header>
        <div className="grid">
          <form className="card" onSubmit={save} autoComplete="off">
            <h2>This visit</h2>
            <fieldset>
              <legend>Patient</legend>
              <div className="row">
                {field('pid', 'Study ID', { mode: 'text', basis: 130 })}
                {field('age', 'Age (years)')}
                {field('weight', 'Weight (kg)', { mode: 'decimal' })}
                {field('height', 'Height (cm)')}
                {field('gaw', 'Gestation (weeks)')}
                {field('gad', '+ days')}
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
                {field('utpi', 'Uterine artery PI (mean)', { mode: 'decimal' })}
                {field('fmf', 'FMF risk of preterm preeclampsia: 1 in', { basis: 190 })}
              </div>
              <p className="hint">This prototype does not calculate the FMF risk yet. Run the values above through the free <a href="https://courses.fetalmedicine.com/calculator/pe?locale=en">FMF calculator</a> and enter its result here.</p>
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
              <header><h4>SOGP 2022 pathway (Pakistan)</h4><span className={`pill ${r.sogp}`}>{{ up: 'High risk', none: 'Below cut-off', wait: 'Needs FMF risk' }[r.sogp]}</span></header>
              {r.sogp === 'wait' && <p className="says">SOGP asks for a risk from maternal factors plus mean arterial pressure at least, with a cut-off of 1 in 100. {r.map && <>Mean arterial pressure is <b className="num">{r.map.toFixed(1)} mmHg</b>. </>}Enter the FMF calculator result to finish this step.</p>}
              {r.sogp === 'up' && <p className="says">FMF risk <b className="num">1 in {r.fmf}</b> is at or above 1 in 100. <b>SOGP advises aspirin 150 mg at bedtime, started before 16 weeks and continued to 36 weeks, and calcium 1 g daily from week 16.</b></p>}
              {r.sogp === 'none' && <p className="says">FMF risk <b className="num">1 in {r.fmf}</b> is below the 1 in 100 cut-off. SOGP does not advise aspirin on this result.</p>}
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
                    <td><button type="button" className={`btn${p.aspirin ? ' on' : ''}`} aria-pressed={p.aspirin} onClick={() => setPatients(patients.map((q, j) => (j === i ? { ...q, aspirin: !q.aspirin } : q)))}>{p.aspirin ? 'Yes' : 'No'}</button></td>
                    <td>
                      <select aria-label={`Outcome for ${p.form.pid}`} value={p.outcome} onChange={(e) => setPatients(patients.map((q, j) => (j === i ? { ...q, outcome: e.target.value as Outcome } : q)))}>
                        {OUTCOMES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="sample">Demo-001 to Demo-003 are invented examples, and their FMF risk values are illustrative, not calculator output. Entries are kept only while this page is open.</p>
        </section>
      </div>
    </>
  )
}
