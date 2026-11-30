import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { api, lines, toAmount, type GroupSummary } from '../api'
import { useI18n } from '../i18n'

export function statusOf(d: { drawn: boolean; finished: boolean }) {
  if (d.finished) return { key: 'statusFinished', cls: 'done' } as const
  if (d.drawn) return { key: 'statusDrawn', cls: 'drawn' } as const
  return { key: 'statusNoDraw', cls: '' } as const
}

export default function Home() {
  const nav = useNavigate()
  const { t, date, budget } = useI18n()
  const [name, setName] = useState('')
  const [names, setNames] = useState('')
  const [endDate, setEndDate] = useState('')
  const [minAmount, setMinAmount] = useState('')
  const [maxAmount, setMaxAmount] = useState('')
  const [currency, setCurrency] = useState('')
  const [error, setError] = useState('')
  const [groups, setGroups] = useState<GroupSummary[] | null>(null)

  const reload = () => api.listGroups().then(setGroups).catch((e) => setError(e.message))
  useEffect(() => { reload() }, [])

  async function finish(id: string) {
    if (!confirm(t('confirmFinish'))) return
    try {
      await api.finish(id)
      await reload()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    try {
      const { id } = await api.createGroup(name.trim() || t('defaultGroupName'), lines(names), endDate || null, {
        min: toAmount(minAmount),
        max: toAmount(maxAmount),
        currency,
      })
      nav(`/grupo/${id}`)
    } catch (err) {
      setError((err as Error).message)
    }
  }

  return (
    <>
      <h1>{t('homeTitle')}</h1>
      <p className="lede">{t('homeLede')}</p>

      {groups && groups.length > 0 && (
        <>
          <h2>{t('myGroups')}</h2>
          <ul className="rows">
            {groups.map((d) => (
              <li key={d.id}>
                <Link to={`/grupo/${d.id}`} className="name">{d.name}</Link>
                <div className="meta">
                  <span className={`chip ${statusOf(d).cls}`}>{t(statusOf(d).key)}</span>
                  <span>{t('participantsCount', { n: d.participantCount })}</span>
                  <span>{d.endDate ? t('endsOn', { date: date(d.endDate) }) : t('noEndDate')}</span>
                  {budget(d.budget) && <span>{budget(d.budget)}</span>}
                </div>
                {d.drawn && !d.finished && (
                  <div className="actions">
                    <button className="small" disabled={!d.canFinish} onClick={() => finish(d.id)}>
                      {t('finish')}
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <h2>{groups && groups.length > 0 ? t('createAnother') : t('createFirst')}</h2>
      <form onSubmit={submit}>
        <label>
          {t('groupName')}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('groupNamePh')} />
        </label>
        <label>
          {t('endDate')}
          <span className="hint">{t('endDateOptional')}</span>
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
        </label>
        <fieldset className="budget">
          <legend>{t('budget')}</legend>
          <span className="hint">{t('budgetHint')}</span>
          <div className="budget-grid">
            <label>{t('minAmount')}
              <input type="number" inputMode="decimal" min="0" step="any" value={minAmount} onChange={(e) => setMinAmount(e.target.value)} />
            </label>
            <label>{t('maxAmount')}
              <input type="number" inputMode="decimal" min="0" step="any" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
            </label>
            <label>{t('currency')}
              <input maxLength={8} value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder={t('currencyPh')} />
            </label>
          </div>
        </fieldset>
        <label>
          {t('participants')}
          <span className="hint">{t('participantsHint')}</span>
          <textarea rows={7} required value={names} onChange={(e) => setNames(e.target.value)} placeholder={'Ana\nBeto\nCarla'} />
        </label>
        <button type="submit">{t('createGroup')}</button>
        {error && <p className="error">{error}</p>}
      </form>
    </>
  )
}
