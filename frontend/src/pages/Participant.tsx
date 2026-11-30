import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, lines, type Me } from '../api'
import { useI18n } from '../i18n'
import { InstallGuide, Notifications } from '../Notifications'

function Slip({ receiver }: { receiver: NonNullable<Me['receiver']> }) {
  // Starts folded on every visit so nobody can read the name over your shoulder.
  const [open, setOpen] = useState(false)
  const { t } = useI18n()
  return (
    <>
      <button className={`slip ${open ? 'open' : 'closed'}`} onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? (
          <span className="inside">
            <span className="small-note">{t('giftTo')}</span>
            <span className="name">{receiver.name}</span>
          </span>
        ) : (
          <>
            <span className="big-note">{t('slipFolded')}</span>
            <span className="small-note">{t('tapToOpen')}</span>
          </>
        )}
      </button>
      {open && (
        <>
          <button className="small secondary" onClick={() => setOpen(false)}>{t('refold')}</button>
          <h2>{t('theirWishes', { name: receiver.name })}</h2>
          {receiver.wishlist.length ? (
            <ul className="ruled">{receiver.wishlist.map((item, i) => <li key={i}>{item}</li>)}</ul>
          ) : (
            <p className="hint">{t('noWishes', { name: receiver.name })}</p>
          )}
        </>
      )}
    </>
  )
}

export default function Participant() {
  const { token = '' } = useParams()
  return <MyPage token={token} />
}

/** A participant's own view. `embedded` = shown inside the organizer page (no header, notifications or install guide). */
export function MyPage({ token, embedded = false }: { token: string; embedded?: boolean }) {
  const { t, date, budget } = useI18n()
  const [me, setMe] = useState<Me | null>(null)
  const [text, setText] = useState('')
  const [status, setStatus] = useState('')

  // Per-person manifest: the installed app opens this person's own page, not the organizer login.
  useEffect(() => {
    if (embedded) return
    const link = document.createElement('link')
    link.rel = 'manifest'
    link.href = `/api/p/${token}/manifest.webmanifest`
    document.head.appendChild(link)
    return () => link.remove()
  }, [token, embedded])

  useEffect(() => {
    api.getMe(token).then((m) => {
      setMe(m)
      setText(m.wishlist.join('\n'))
    }).catch((e) => setStatus(e.message))
  }, [token])

  async function save(e: React.FormEvent) {
    e.preventDefault()
    try {
      await api.saveWishlist(token, lines(text))
      setStatus(t('listSaved'))
    } catch (err) {
      setStatus((err as Error).message)
    }
  }

  if (!me) return <p className={status ? 'error' : 'hint'}>{status || t('loading')}</p>

  return (
    <>
      {!embedded && (
        <>
          <h1>{t('hello', { name: me.name })}</h1>
          <p className="hint">
            {me.endDate && !me.finished ? t('groupLineEnds', { group: me.group, date: date(me.endDate) }) : t('groupLine', { group: me.group })}
          </p>
          {budget(me.budget) && <p className="budget-note">{t('suggestedBudget', { range: budget(me.budget) ?? '' })}</p>}
          {me.finished && <p className="notice">{t('overNotice')}</p>}
        </>
      )}

      <h2>{t('yourSecretFriend')}</h2>
      {me.drawn && me.receiver ? (
        <Slip receiver={me.receiver} />
      ) : (
        <p>{t('notDrawnYet')}</p>
      )}

      <h2>{t('yourWishlist')}</h2>
      <p className="hint">{t('wishHint')}</p>
      <form onSubmit={save}>
        <textarea
          aria-label={t('yourWishlist')}
          rows={6}
          disabled={me.finished}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('wishPh')}
        />
        <button type="submit" disabled={me.finished}>{t('saveList')}</button>
        {status && <p className="hint" role="status">{status}</p>}
      </form>

      {!embedded && (
        <>
          <Notifications token={token} />
          <InstallGuide />
        </>
      )}
    </>
  )
}
