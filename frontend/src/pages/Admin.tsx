import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, toAmount, type AdminGroup } from '../api'
import { useI18n } from '../i18n'
import { statusOf } from './Home'
import { MyPage } from './Participant'

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  // Native <details>: keyboard accessible and collapsible without extra state.
  return (
    <details className="panel">
      <summary><h2>{title}</h2></summary>
      <div className="panel-body">{children}</div>
    </details>
  )
}

export default function Admin() {
  const { id = '' } = useParams()
  const { t, date, budget } = useI18n()
  const [group, setGroup] = useState<AdminGroup | null>(null)
  const [newName, setNewName] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')
  const [bMin, setBMin] = useState('')
  const [bMax, setBMax] = useState('')
  const [bCur, setBCur] = useState('')
  const [bSaved, setBSaved] = useState(false)
  const [editing, setEditing] = useState(false)
  const [nameDraft, setNameDraft] = useState('')

  useEffect(() => {
    api.getGroup(id).then((g) => { setGroup(g); loadBudget(g) }).catch((e) => setError(e.message))
  }, [id])

  function loadBudget(g: AdminGroup) {
    setBMin(g.budget.min?.toString() ?? '')
    setBMax(g.budget.max?.toString() ?? '')
    setBCur(g.budget.currency)
  }

  async function saveBudget(e: React.FormEvent) {
    e.preventDefault()
    await act(() => api.setBudget(id, { min: toAmount(bMin), max: toAmount(bMax), currency: bCur }))
    setBSaved(true)
    setTimeout(() => setBSaved(false), 2000)
  }

  async function saveName(e: React.FormEvent) {
    e.preventDefault()
    try {
      setError('')
      setGroup(await api.setName(id, nameDraft))
      setEditing(false)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function act(fn: () => Promise<AdminGroup>) {
    try {
      setError('')
      setGroup(await fn())
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function copy(id: string, url: string) {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(id)
      setTimeout(() => setCopied(''), 1800)
    } catch {
      setError(t('copyError'))
    }
  }

  if (!group) return <p className={error ? 'error' : 'hint'}>{error || t('loading')}</p>
  const link = (t: string) => `${window.location.origin}/p/${t}`
  const st = statusOf(group)
  const mine = group.participants.find((p) => p.id === group.myParticipantId)

  return (
    <>
      {editing ? (
        <form onSubmit={saveName} className="row">
          <input aria-label={t('groupName')} value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} maxLength={200} required autoFocus />
          <button type="submit">{t('saveName')}</button>
          <button type="button" className="secondary" onClick={() => { setEditing(false); setError('') }}>{t('cancel')}</button>
        </form>
      ) : (
        <>
          <h1>{group.name}</h1>
          {!group.finished && (
            <button type="button" className="secondary" onClick={() => { setNameDraft(group.name); setEditing(true) }}>
              {t('editName')}
            </button>
          )}
        </>
      )}
      {editing && error && <p className="error" role="alert">{error}</p>}
      <div className="meta">
        <span className={`chip ${st.cls}`}>{t(st.key)}</span>
        <span>{group.endDate ? t('endsOn', { date: date(group.endDate) }) : t('noEndDate')}</span>
      </div>
      <p className="hint" style={{ marginTop: 12 }}>
        {t('organizerNote')}
      </p>

      <Panel title={t('participantsTitle', { n: group.participants.length })}>
      <p className="hint">{t('sendLinksHint')}</p>
      <ul className="rows">
        {group.participants.map((p) => (
          <li key={p.id}>
            <span className="name">{p.name}</span>
            <div className="link-row">
              <input readOnly aria-label={t('linkOf', { name: p.name })} value={link(p.token)} onFocus={(e) => e.currentTarget.select()} />
              <div className="actions">
                <button className="small secondary" onClick={() => copy(p.id, link(p.token))}>
                  {copied === p.id ? t('copied') : t('copyLink')}
                </button>
                {!group.drawn && (
                  <button className="small secondary" onClick={() => act(() => api.removeParticipant(id, p.id))}>
                    {t('remove')}
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ul>

      {!group.drawn && (
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault()
            act(() => api.addParticipant(id, newName)).then(() => setNewName(''))
          }}
        >
          <input aria-label={t('addPh')} value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t('addPh')} required />
          <button type="submit" className="secondary">{t('add')}</button>
        </form>
      )}
      </Panel>

      <Panel title={t('adminMeTitle')}>
      <p className="hint">{t('adminMeHint')}</p>
      {mine ? (
        <p>
          <strong>{mine.name}</strong>
          <span className="hint"> · {t('adminMeLocked')}</span>
        </p>
      ) : (
        <select
          aria-label={t('adminMeTitle')}
          style={{ maxWidth: 280 }}
          value=""
          onChange={(e) => {
            const p = group.participants.find((x) => x.id === e.target.value)
            if (p && confirm(t('adminMeConfirm', { name: p.name }))) act(() => api.setMe(id, p.id))
          }}
        >
          <option value="">{t('adminMeChoose')}</option>
          {group.participants.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      )}
      {mine && (
        <section aria-label={t('adminMeTitle')} style={{ marginTop: 12 }}>
          <MyPage key={mine.token} token={mine.token} embedded />
        </section>
      )}
      </Panel>

      <Panel title={t('adminTitle')}>
      <h3>{t('budget')}</h3>
      {group.finished ? (
        <p>{budget(group.budget) ?? t('noBudget')}</p>
      ) : (
        <form onSubmit={saveBudget}>
          <p className="hint">{t('budgetHint')}</p>
          <div className="budget-grid">
            <label>{t('minAmount')}
              <input type="number" inputMode="decimal" min="0" step="any" value={bMin} onChange={(e) => setBMin(e.target.value)} />
            </label>
            <label>{t('maxAmount')}
              <input type="number" inputMode="decimal" min="0" step="any" value={bMax} onChange={(e) => setBMax(e.target.value)} />
            </label>
            <label>{t('currency')}
              <input maxLength={8} value={bCur} onChange={(e) => setBCur(e.target.value)} placeholder={t('currencyPh')} />
            </label>
          </div>
          <div className="row">
            <button type="submit" className="secondary">{t('saveBudget')}</button>
            {bSaved && <span className="hint" role="status">{t('budgetSaved')}</span>}
          </div>
        </form>
      )}

      <h3>{t('endDate')}</h3>
      {group.finished ? (
        <p>{group.endDate ? date(group.endDate) : t('noDateSet')}</p>
      ) : (
        <>
          <p className="hint">{t('endDateHint')}</p>
          <input
            type="date"
            aria-label={t('endDate')}
            style={{ maxWidth: 240 }}
            value={group.endDate ?? ''}
            onChange={(e) => act(() => api.setEndDate(id, e.target.value || null))}
          />
        </>
      )}
      </Panel>

      <h2>{t('drawTitle')}</h2>
      {group.finished ? (
        <p className="notice">{t('overNoticeAdmin')}</p>
      ) : group.drawn ? (
        <>
          <p>{t('drawnText')}</p>
          <div className="row">
            <button disabled={!group.canFinish} onClick={() => {
              if (confirm(t('confirmFinish')))
                act(() => api.finish(id))
            }}>
              {t('finish')}
            </button>
            <button className="secondary" onClick={() => act(() => api.reset(id))}>{t('undoDraw')}</button>
          </div>
          {!group.canFinish && group.endDate && (
            <p className="hint" style={{ marginTop: 12 }}>{t('canFinishFrom', { date: date(group.endDate) })}</p>
          )}
        </>
      ) : (
        <>
          <button disabled={group.participants.length < 3} onClick={() => act(() => api.draw(id))}>
            {t('runDraw')}
          </button>
          {group.participants.length < 3 && <p className="hint" style={{ marginTop: 12 }}>{t('needThree')}</p>}
        </>
      )}
      {!editing && error && <p className="error" style={{ marginTop: 12 }}>{error}</p>}
    </>
  )
}
