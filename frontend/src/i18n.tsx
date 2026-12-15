import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

export type Lang = 'es' | 'en'
type Params = Record<string, string | number>
type Entry = string | ((p: Params) => string)

const es = {
  appTitle: 'Amigo secreto',
  brand: 'amigo secreto',
  signOut: 'Salir',
  loading: 'Cargando…',
  connecting: 'Conectando con el inicio de sesión…',
  signingIn: 'Entrando…',
  signInFailed: 'No se pudo completar el inicio de sesión.',
  signInAgain: 'Iniciar sesión de nuevo',
  notFound: 'Esta página no existe.',
  goHome: 'Volver al inicio',
  language: 'Idioma',
  switchToLight: 'Cambiar a modo claro',
  switchToDark: 'Cambiar a modo oscuro',

  homeTitle: 'Amigo secreto',
  homeLede: 'Sorteen entre todos. Cada quien descubre solo a quién le toca.',
  myGroups: 'Mis grupos',
  participantsCount: (p) => (p.n === 1 ? '1 participante' : `${p.n} participantes`),
  endsOn: 'Termina el {date}',
  noEndDate: 'Sin fecha de término',
  finish: 'Finalizar amigo secreto',
  confirmFinish: '¿Finalizar el amigo secreto? Ya no se podrá deshacer el sorteo ni editar las listas.',
  createAnother: 'Crear otro grupo',
  createFirst: 'Crea tu primer grupo',
  groupName: 'Nombre del grupo',
  groupNamePh: 'Navidad en familia',
  editName: 'Editar nombre',
  saveName: 'Guardar nombre',
  cancel: 'Cancelar',
  defaultGroupName: 'Amigo secreto',
  endDate: 'Fecha de término',
  endDateOptional: 'Opcional. Ese día podrás finalizar el amigo secreto.',
  participants: 'Participantes',
  participantsHint: 'Un nombre por línea. Mínimo 3.',
  createGroup: 'Crear grupo',
  budget: 'Presupuesto para regalos',
  budgetHint: 'Opcional. Rango de precio sugerido para cada regalo.',
  minAmount: 'Mínimo',
  maxAmount: 'Máximo',
  currency: 'Moneda',
  currencyPh: 'CLP, USD, $',
  budgetBetween: 'Entre {min} y {max}',
  budgetFrom: 'Desde {min}',
  budgetUpTo: 'Hasta {max}',
  noBudget: 'Sin presupuesto definido',
  saveBudget: 'Guardar presupuesto',
  budgetSaved: 'Presupuesto guardado',
  suggestedBudget: 'Presupuesto sugerido: {range}',
  statusNoDraw: 'Sin sorteo',
  statusDrawn: 'Sorteo hecho',
  statusFinished: 'Finalizado',

  organizerNote: 'Esta es tu página de organizador. Aquí no verás quién le regala a quién.',
  participantsTitle: 'Participantes ({n})',
  sendLinksHint: 'Envía a cada persona su link privado. Con él ve su papelito y edita su lista de deseos.',
  linkOf: 'Link de {name}',
  copyLink: 'Copiar link',
  copied: 'Copiado',
  copyError: 'No se pudo copiar. Selecciona el link y cópialo a mano.',
  remove: 'Quitar',
  addPh: 'Nombre del participante',
  add: 'Agregar',
  noDateSet: 'Sin fecha definida',
  endDateHint: 'El botón para finalizar se activa ese día. Sin fecha, se activa apenas hagas el sorteo.',
  drawTitle: 'Sorteo',
  overNoticeAdmin: 'Este amigo secreto terminó. Ya no se pueden hacer cambios.',
  drawnText: 'Listo, ya se sorteó. Cada persona puede abrir su papelito con su link.',
  undoDraw: 'Deshacer sorteo',
  canFinishFrom: 'Podrás finalizar desde el {date}.',
  runDraw: 'Hacer sorteo',
  needThree: 'Necesitas al menos 3 participantes.',

  hello: 'Hola, {name}',
  groupLine: 'Grupo {group}',
  groupLineEnds: 'Grupo {group}, termina el {date}',
  overNotice: 'Este amigo secreto terminó. ¡Gracias por participar!',
  yourSecretFriend: 'Tu amigo secreto',
  notDrawnYet: 'Todavía no se hace el sorteo. Cuando esté listo, tu papelito aparecerá aquí.',
  slipFolded: 'Tu papelito está doblado',
  tapToOpen: 'Toca para abrirlo',
  giftTo: 'Le regalas a',
  refold: 'Volver a doblar',
  theirWishes: 'Lo que le gustaría a {name}',
  noWishes: '{name} aún no escribe su lista. Vuelve a mirar más tarde.',
  yourWishlist: 'Tu lista de deseos',
  wishHint: 'Quien te regale la verá, pero no sabrás quién es.',
  wishPh: 'Un libro de cocina\nCalcetines de lana\nUna taza',
  saveList: 'Guardar lista',
  listSaved: 'Lista guardada',
  photos: 'Fotos de referencia',
  photosHint: 'Sube fotos de cosas que te gustan (hasta {max}). Se achican solas para no ocupar espacio.',
  addPhoto: 'Agregar foto',
  uploadingPhoto: 'Subiendo foto…',
  deletePhoto: 'Quitar foto {n}',
  photoAlt: 'Foto de referencia {n}',
  theirPhotos: 'Fotos que dejó {name}',

  err_auth_required: 'Inicia sesión para continuar.',
  err_invalid_session: 'Tu sesión no es válida o venció.',
  err_wrong_client: 'El token es de otra aplicación.',
  err_keycloak_unreachable: 'No se pudo contactar al servicio de inicio de sesión.',
  adminTitle: 'Administración',
  adminMeTitle: 'Mi participación',
  adminMeHint: 'Si tú también participas, elige quién eres y verás aquí tu amigo secreto y tu lista de deseos, sin abrir tu link.',
  adminMeChoose: 'Elige quién eres…',
  adminMeLocked: 'Ya elegiste quién eres; no se puede cambiar.',
  adminMeConfirm: '¿Confirmas que tú eres {name}? No podrás cambiarlo después.',
  err_me_locked: 'Ya elegiste quién eres y no se puede cambiar.',
  pushTitle: 'Avisos en tu dispositivo',
  pushIntro: 'Recibe un aviso cuando tu amigo secreto agregue o cambie algo en su lista de deseos.',
  pushPrivacy: 'El aviso no incluye nombres ni el contenido de la lista.',
  pushCooldown: 'Cuando guardas cambios en tu lista, tu amigo secreto recibe un aviso. Si haces varios cambios en menos de 10 minutos, solo se avisa el primero.',
  pushEnable: 'Activar avisos',
  pushDisable: 'Desactivar avisos',
  pushTest: 'Enviar aviso de prueba',
  pushOn: 'Avisos activados en este dispositivo.',
  pushTestSent: 'Enviado. Debería llegarte en unos segundos.',
  pushDenied: 'Bloqueaste las notificaciones de este sitio. Actívalas en los ajustes del navegador y vuelve a intentarlo.',
  pushUnsupported: 'Este navegador no permite recibir avisos. Prueba con Chrome, Edge, Firefox o Safari actualizado.',
  pushNeedsInstall: 'En iPhone y iPad los avisos solo funcionan si instalas esta página en la pantalla de inicio. Sigue los pasos de abajo y abre la página desde el nuevo ícono.',
  pushFailed: 'No se pudieron activar los avisos. Inténtalo de nuevo.',
  pushBrave: 'Brave bloquea los avisos push por defecto. Abre brave://settings/privacy, activa "Usar servicios de Google para mensajes push", reinicia Brave y vuelve a intentarlo.',
  installTitle: 'Instalar en la pantalla de inicio',
  installIntro: 'Así abres tu página con un toque, como una app. No necesitas cuenta ni contraseña: la app instalada abre directo tu página.',
  installDone: 'Ya estás usando la versión instalada.',
  installIosTitle: 'iPhone o iPad (Safari)',
  installIos1: 'Abre este link en Safari. Si te llegó por WhatsApp u otra app, toca el ícono de compartir o los tres puntos y elige "Abrir en Safari".',
  installIos2: 'Toca el botón Compartir (el cuadrado con una flecha hacia arriba).',
  installIos3: 'Desliza y elige "Añadir a pantalla de inicio".',
  installIos4: 'Toca "Añadir". Desde ahora abre la app con el nuevo ícono.',
  installAndroidTitle: 'Android (Chrome)',
  installAndroid1: 'Abre este link en Chrome.',
  installAndroid2: 'Toca el menú ⋮ de arriba a la derecha.',
  installAndroid3: 'Elige "Instalar aplicación" o "Añadir a pantalla de inicio" y confirma.',
  installDesktopTitle: 'Computador (Chrome o Edge)',
  installDesktop1: 'En la barra de direcciones aparece un ícono de instalar (una pantalla con una flecha). Púlsalo y confirma.',
  err_invalid_push_endpoint: 'Este navegador no es compatible con los avisos.',
  err_push_disabled: 'Los avisos no están disponibles en este servidor.',
  err_no_push_subscription: 'Primero activa los avisos en este dispositivo.',
  err_too_many_requests: 'Espera unos segundos antes de volver a intentarlo.',
  err_group_not_found: 'Grupo no encontrado.',
  err_participant_not_found: 'Participante no encontrado.',
  err_empty_name: 'El nombre no puede estar vacío.',
  err_already_drawn: 'El sorteo ya se hizo.',
  err_min_participants: 'Se necesitan al menos 3 participantes.',
  err_already_finished: 'Este amigo secreto ya está finalizado.',
  err_not_drawn: 'Primero hay que hacer el sorteo.',
  err_too_early: 'Todavía no llega la fecha de término.',
  err_invalid_budget: 'El mínimo no puede ser mayor que el máximo, ni los montos negativos.',
  err_photo_too_big: 'La foto es demasiado grande, incluso comprimida. Prueba con otra.',
  err_invalid_photo: 'Ese archivo no es una foto válida (JPG, PNG o WebP).',
  err_too_many_photos: 'Ya llegaste al máximo de fotos. Quita una para subir otra.',
  err_photo_not_found: 'Foto no encontrada.',
  err_unexpected: 'Ocurrió un error inesperado.',
} satisfies Record<string, Entry>

type Key = keyof typeof es

const en: Record<Key, Entry> = {
  appTitle: 'Secret Santa',
  brand: 'secret santa',
  signOut: 'Sign out',
  loading: 'Loading…',
  connecting: 'Connecting to sign-in…',
  signingIn: 'Signing you in…',
  signInFailed: 'Sign-in could not be completed.',
  signInAgain: 'Sign in again',
  notFound: "This page doesn't exist.",
  goHome: 'Back to home',
  language: 'Language',
  switchToLight: 'Switch to light mode',
  switchToDark: 'Switch to dark mode',

  homeTitle: 'Secret Santa',
  homeLede: 'Draw names together. Everyone finds out only who they got.',
  myGroups: 'My groups',
  participantsCount: (p) => (p.n === 1 ? '1 participant' : `${p.n} participants`),
  endsOn: 'Ends on {date}',
  noEndDate: 'No end date',
  finish: 'Finish Secret Santa',
  confirmFinish: 'Finish this Secret Santa? The draw can no longer be undone and wish lists can no longer be edited.',
  createAnother: 'Create another group',
  createFirst: 'Create your first group',
  groupName: 'Group name',
  groupNamePh: 'Family Christmas',
  editName: 'Edit name',
  saveName: 'Save name',
  cancel: 'Cancel',
  defaultGroupName: 'Secret Santa',
  endDate: 'End date',
  endDateOptional: 'Optional. From that day you can finish the Secret Santa.',
  participants: 'Participants',
  participantsHint: 'One name per line. At least 3.',
  createGroup: 'Create group',
  budget: 'Gift budget',
  budgetHint: 'Optional. Suggested price range for each gift.',
  minAmount: 'Minimum',
  maxAmount: 'Maximum',
  currency: 'Currency',
  currencyPh: 'USD, EUR, $',
  budgetBetween: 'Between {min} and {max}',
  budgetFrom: 'From {min}',
  budgetUpTo: 'Up to {max}',
  noBudget: 'No budget set',
  saveBudget: 'Save budget',
  budgetSaved: 'Budget saved',
  suggestedBudget: 'Suggested budget: {range}',
  statusNoDraw: 'Not drawn yet',
  statusDrawn: 'Drawn',
  statusFinished: 'Finished',

  organizerNote: "This is your organizer page. You won't see here who is giving to whom.",
  participantsTitle: 'Participants ({n})',
  sendLinksHint: 'Send each person their private link. With it they open their slip and edit their wish list.',
  linkOf: "{name}'s link",
  copyLink: 'Copy link',
  copied: 'Copied',
  copyError: "Couldn't copy. Select the link and copy it by hand.",
  remove: 'Remove',
  addPh: 'Participant name',
  add: 'Add',
  noDateSet: 'No date set',
  endDateHint: 'The finish button unlocks on that day. With no date, it unlocks right after the draw.',
  drawTitle: 'Draw',
  overNoticeAdmin: 'This Secret Santa is over. No more changes can be made.',
  drawnText: 'Done, the draw is complete. Everyone can open their slip with their link.',
  undoDraw: 'Undo draw',
  canFinishFrom: "You'll be able to finish from {date}.",
  runDraw: 'Run the draw',
  needThree: 'You need at least 3 participants.',

  hello: 'Hi, {name}',
  groupLine: 'Group {group}',
  groupLineEnds: 'Group {group}, ends on {date}',
  overNotice: 'This Secret Santa is over. Thanks for taking part!',
  yourSecretFriend: 'Your secret friend',
  notDrawnYet: "The draw hasn't happened yet. When it's ready, your slip will show up here.",
  slipFolded: 'Your slip is folded',
  tapToOpen: 'Tap to open it',
  giftTo: "You're giving a gift to",
  refold: 'Fold it again',
  theirWishes: 'What {name} would like',
  noWishes: "{name} hasn't written a list yet. Check back later.",
  yourWishlist: 'Your wish list',
  wishHint: "Whoever gives you a gift will see it, but you won't know who.",
  wishPh: 'A cookbook\nWool socks\nA mug',
  saveList: 'Save list',
  listSaved: 'List saved',
  photos: 'Reference photos',
  photosHint: 'Upload photos of things you like (up to {max}). They get shrunk automatically to save space.',
  addPhoto: 'Add photo',
  uploadingPhoto: 'Uploading photo…',
  deletePhoto: 'Remove photo {n}',
  photoAlt: 'Reference photo {n}',
  theirPhotos: 'Photos from {name}',

  err_auth_required: 'Sign in to continue.',
  err_invalid_session: 'Your session is invalid or has expired.',
  err_wrong_client: 'The token was issued for a different application.',
  err_keycloak_unreachable: "Couldn't reach the sign-in service.",
  adminTitle: 'Administration',
  adminMeTitle: 'My participation',
  adminMeHint: "If you take part too, pick who you are and you'll see your secret friend and your wish list here, without opening your link.",
  adminMeChoose: 'Pick who you are…',
  adminMeLocked: "You've already chosen who you are; it can't be changed.",
  adminMeConfirm: "Confirm that you are {name}? You won't be able to change it later.",
  err_me_locked: "You've already chosen who you are and it can't be changed.",
  pushTitle: 'Notifications on your device',
  pushIntro: 'Get a notification when your secret friend adds or changes something on their wish list.',
  pushPrivacy: "The notification doesn't include names or the contents of the list.",
  pushCooldown: 'When you save changes to your list, your secret friend gets a notification. If you make several changes within 10 minutes, only the first one is notified.',
  pushEnable: 'Turn on notifications',
  pushDisable: 'Turn off notifications',
  pushTest: 'Send a test notification',
  pushOn: 'Notifications are on for this device.',
  pushTestSent: 'Sent. It should arrive in a few seconds.',
  pushDenied: 'You blocked notifications for this site. Allow them in your browser settings and try again.',
  pushUnsupported: "This browser can't receive notifications. Try an up-to-date Chrome, Edge, Firefox or Safari.",
  pushNeedsInstall: 'On iPhone and iPad, notifications only work if you add this page to your Home Screen. Follow the steps below and open the page from the new icon.',
  pushFailed: "Couldn't turn on notifications. Please try again.",
  pushBrave: 'Brave blocks push notifications by default. Open brave://settings/privacy, turn on "Use Google services for push messaging", restart Brave and try again.',
  installTitle: 'Add to your Home Screen',
  installIntro: 'This opens your page with one tap, like an app. No account or password needed: the installed app opens straight to your page.',
  installDone: "You're already using the installed version.",
  installIosTitle: 'iPhone or iPad (Safari)',
  installIos1: 'Open this link in Safari. If it reached you through WhatsApp or another app, tap the share icon or the three dots and choose "Open in Safari".',
  installIos2: 'Tap the Share button (the square with an arrow pointing up).',
  installIos3: 'Scroll down and choose "Add to Home Screen".',
  installIos4: 'Tap "Add". From now on, open the app from the new icon.',
  installAndroidTitle: 'Android (Chrome)',
  installAndroid1: 'Open this link in Chrome.',
  installAndroid2: 'Tap the ⋮ menu at the top right.',
  installAndroid3: 'Choose "Install app" or "Add to Home screen" and confirm.',
  installDesktopTitle: 'Computer (Chrome or Edge)',
  installDesktop1: 'An install icon (a screen with an arrow) shows up in the address bar. Click it and confirm.',
  err_invalid_push_endpoint: "This browser isn't compatible with notifications.",
  err_push_disabled: "Notifications aren't available on this server.",
  err_no_push_subscription: 'Turn on notifications on this device first.',
  err_too_many_requests: 'Wait a few seconds before trying again.',
  err_group_not_found: 'Group not found.',
  err_participant_not_found: 'Participant not found.',
  err_empty_name: "The name can't be empty.",
  err_already_drawn: 'The draw has already been done.',
  err_min_participants: 'At least 3 participants are needed.',
  err_already_finished: 'This Secret Santa is already finished.',
  err_not_drawn: 'Run the draw first.',
  err_too_early: "The end date hasn't arrived yet.",
  err_invalid_budget: "The minimum can't be higher than the maximum, and amounts can't be negative.",
  err_photo_too_big: 'That photo is too big, even compressed. Try another one.',
  err_invalid_photo: "That file isn't a valid photo (JPG, PNG or WebP).",
  err_too_many_photos: "You've reached the photo limit. Remove one to add another.",
  err_photo_not_found: 'Photo not found.',
  err_unexpected: 'Something unexpected went wrong.',
}

const dicts: Record<Lang, Record<Key, Entry>> = { es, en }

const LANG_KEY = 'amigo:lang'
function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(LANG_KEY)
    if (saved === 'es' || saved === 'en') return saved
  } catch { /* storage blocked: fall back to the browser language */ }
  return navigator.language.toLowerCase().startsWith('en') ? 'en' : 'es'
}

// Module-level current language so non-React code (the API client) can translate too.
let current: Lang = initialLang()

export function translate(key: Key, params: Params = {}, lang: Lang = current): string {
  const entry = dicts[lang][key]
  if (typeof entry === 'function') return entry(params)
  return entry.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''))
}

/** Maps a backend error code to a translated message. */
export function errorMessage(code: unknown): string {
  const key = `err_${String(code)}` as Key
  return key in es ? translate(key) : translate('err_unexpected')
}

export function formatDate(iso: string, lang: Lang = current): string {
  return new Date(iso + 'T00:00:00').toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' })
}

export function formatMoney(amount: number, currency: string, lang: Lang = current): string {
  const c = currency.trim()
  if (/^[A-Za-z]{3}$/.test(c)) {
    try {
      return new Intl.NumberFormat(lang, { style: 'currency', currency: c.toUpperCase(), maximumFractionDigits: 2 }).format(amount)
    } catch { /* unknown ISO code: fall through to plain formatting */ }
  }
  const n = new Intl.NumberFormat(lang, { maximumFractionDigits: 2 }).format(amount)
  return c ? `${c} ${n}` : n
}

/** Human text for a budget range, or null when none is set. */
export function formatBudget(b: { min: number | null; max: number | null; currency: string }, lang: Lang = current): string | null {
  const min = b.min !== null ? formatMoney(b.min, b.currency, lang) : null
  const max = b.max !== null ? formatMoney(b.max, b.currency, lang) : null
  if (min && max) return translate('budgetBetween', { min, max }, lang)
  if (min) return translate('budgetFrom', { min }, lang)
  if (max) return translate('budgetUpTo', { max }, lang)
  return null
}

const Ctx = createContext<{ lang: Lang; setLang: (l: Lang) => void }>({ lang: current, setLang: () => {} })

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current)
  current = lang

  useEffect(() => {
    document.documentElement.lang = lang
    document.title = translate('appTitle', {}, lang)
  }, [lang])

  const setLang = (l: Lang) => {
    current = l
    setLangState(l)
    try { localStorage.setItem(LANG_KEY, l) } catch { /* ignore */ }
  }
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>
}

export function useI18n() {
  const { lang, setLang } = useContext(Ctx)
  return {
    lang,
    setLang,
    t: (key: Key, params?: Params) => translate(key, params, lang),
    date: (iso: string) => formatDate(iso, lang),
    budget: (b: { min: number | null; max: number | null; currency: string }) => formatBudget(b, lang),
  }
}
