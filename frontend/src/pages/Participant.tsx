import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, lines, photoUrl, type Me } from '../api'
import { errorMessage, useI18n } from '../i18n'
import { InstallGuide, Notifications } from '../Notifications'
import { compressPhoto } from '../photos'

const MAX_PHOTOS = 6 // same limit as the server

function PhotoGrid({ token, ids, onDelete }: { token: string; ids: string[]; onDelete?: (id: string) => void }) {
  const { t } = useI18n()
  return (
    <ul className="photos">
      {ids.map((id, i) => (
        <li key={id}>
          <a href={photoUrl(token, id)} target="_blank" rel="noreferrer">
            <img src={photoUrl(token, id)} alt={t('photoAlt', { n: i + 1 })} loading="lazy" decoding="async" />
          </a>
          {onDelete && (
            <button type="button" className="photo-remove" onClick={() => onDelete(id)} aria-label={t('deletePhoto', { n: i + 1 })}>×</button>
          )}
        </li>
      ))}
    </ul>
  )
}

function MyPhotos({ token, initial, disabled }: { token: string; initial: string[]; disabled: boolean }) {
  const { t } = useI18n()
  const [ids, setIds] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const input = useRef<HTMLInputElement>(null)

  async function add(files: FileList | null) {
    if (!files?.length) return
    setBusy(true)
    setStatus(t('uploadingPhoto'))
    try {
      for (const file of Array.from(files).slice(0, MAX_PHOTOS - ids.length)) {
        let photo: Blob
        try {
          photo = await compressPhoto(file)
        } catch (err) {
          // The browser couldn't decode it (e.g. HEIC outside Safari) or it stayed too big.
          throw new Error(errorMessage((err as Error).message === 'photo_too_big' ? 'photo_too_big' : 'invalid_photo'))
        }
        setIds(await api.uploadPhoto(token, photo))
      }
      setStatus('')
    } catch (err) {
      setStatus((err as Error).message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove(id: string) {
    try {
      setIds(await api.deletePhoto(token, id))
    } catch (err) {
      setStatus((err as Error).message)
    }
  }

  return (
    <>
      <h3>{t('photos')}</h3>
      <p className="hint">{t('photosHint', { max: MAX_PHOTOS })}</p>
      {ids.length > 0 && <PhotoGrid token={token} ids={ids} onDelete={disabled ? undefined : remove} />}
      {!disabled && ids.length < MAX_PHOTOS && (
        <label className="photo-add">
          <input ref={input} type="file" accept="image/*" multiple disabled={busy} onChange={(e) => add(e.target.files)} />
          <span className="button secondary small" aria-hidden="true">{t('addPhoto')}</span>
        </label>
      )}
      {status && <p className="hint" role="status">{status}</p>}
    </>
  )
}

function Slip({ token, receiver }: { token: string; receiver: NonNullable<Me['receiver']> }) {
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
          {receiver.photos.length > 0 && (
            <>
              <h3>{t('theirPhotos', { name: receiver.name })}</h3>
              <PhotoGrid token={token} ids={receiver.photos} />
            </>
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
        <Slip token={token} receiver={me.receiver} />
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
      <MyPhotos token={token} initial={me.photos} disabled={me.finished} />

      {!embedded && (
        <>
          <Notifications token={token} />
          <InstallGuide />
        </>
      )}
    </>
  )
}
