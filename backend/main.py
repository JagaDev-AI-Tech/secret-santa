import os
import random
import time
from contextlib import asynccontextmanager
from datetime import date, datetime, timedelta
from decimal import Decimal
from typing import List, Optional
from zoneinfo import ZoneInfo

from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field
from sqlalchemy import select, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

import auth
from auth import CurrentUser
import push
from db import Base, Group, Participant, Photo, PushSubscription, SessionLocal, engine, get_session

TZ = ZoneInfo(os.environ.get("APP_TIMEZONE", "UTC"))


def today() -> date:
    return datetime.now(TZ).date()


@asynccontextmanager
async def lifespan(_: FastAPI):
    for attempt in range(30):  # wait for Postgres to accept connections
        try:
            Base.metadata.create_all(engine)
            with engine.begin() as conn:  # upgrade tables created by earlier versions
                conn.execute(text("ALTER TABLE groups ADD COLUMN IF NOT EXISTS finished BOOLEAN NOT NULL DEFAULT false"))
                conn.execute(text("ALTER TABLE groups ADD COLUMN IF NOT EXISTS end_date DATE"))
                conn.execute(text("ALTER TABLE groups ADD COLUMN IF NOT EXISTS owner_id VARCHAR(64)"))
                conn.execute(text("CREATE INDEX IF NOT EXISTS ix_groups_owner_id ON groups (owner_id)"))
                conn.execute(text("ALTER TABLE groups ADD COLUMN IF NOT EXISTS owner_participant_id VARCHAR(16)"))
                conn.execute(text("ALTER TABLE groups DROP COLUMN IF EXISTS admin_token"))
                conn.execute(text("ALTER TABLE groups ADD COLUMN IF NOT EXISTS min_amount NUMERIC(12,2)"))
                conn.execute(text("ALTER TABLE groups ADD COLUMN IF NOT EXISTS max_amount NUMERIC(12,2)"))
                conn.execute(text("ALTER TABLE groups ADD COLUMN IF NOT EXISTS currency VARCHAR(8) NOT NULL DEFAULT ''"))
                conn.execute(text("ALTER TABLE participants ADD COLUMN IF NOT EXISTS last_push_at TIMESTAMPTZ"))
                conn.execute(text("ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS lang VARCHAR(5) NOT NULL DEFAULT 'es'"))
            break
        except OperationalError:
            if attempt == 29:
                raise
            time.sleep(1)
    yield


app = FastAPI(title="Amigo secreto", lifespan=lifespan)


# ---------- helpers ----------
def _clean(names: List[str]) -> List[str]:
    return [n.strip() for n in names if n.strip()]


def _next_position(g: Group) -> int:
    return max((p.position for p in g.participants), default=-1) + 1


MAX_AMOUNT = Decimal("999999999")


def _check_budget(lo: Optional[Decimal], hi: Optional[Decimal]) -> None:
    for v in (lo, hi):
        if v is not None and (v < 0 or v > MAX_AMOUNT):
            raise HTTPException(400, "invalid_budget")
    if lo is not None and hi is not None and lo > hi:
        raise HTTPException(400, "invalid_budget")


def _budget(g: Group) -> dict:
    return {
        "min": float(g.min_amount) if g.min_amount is not None else None,
        "max": float(g.max_amount) if g.max_amount is not None else None,
        "currency": g.currency,
    }


def _can_finish(g: Group) -> bool:
    return g.drawn and not g.finished and (g.end_date is None or today() >= g.end_date)


def _owned_group(s: Session, gid: str, user: CurrentUser, lock: bool = False) -> Group:
    stmt = select(Group).where(Group.id == gid, Group.owner_id == user.sub)
    if lock:
        stmt = stmt.with_for_update()
    g = s.execute(stmt).scalar_one_or_none()
    if not g:  # same answer for "missing" and "not yours" so ids can't be probed
        raise HTTPException(404, "group_not_found")
    return g


def _group_view(g: Group) -> dict:
    # Deliberately omits receiver_id: the organizer must not see who gives to whom.
    return {
        "id": g.id,
        "name": g.name,
        "drawn": g.drawn,
        "finished": g.finished,
        "endDate": g.end_date.isoformat() if g.end_date else None,
        "canFinish": _can_finish(g),
        "budget": _budget(g),
        "myParticipantId": g.owner_participant_id,
        "participants": [{"id": p.id, "name": p.name, "token": p.token} for p in g.participants],
    }


def _summary(g: Group) -> dict:
    v = _group_view(g)
    v["participantCount"] = len(v.pop("participants"))
    return v


def _draw(participants: List[Participant]) -> None:
    """Single random cycle: nobody gets themselves and there are no closed pairs."""
    order = participants[:]
    random.SystemRandom().shuffle(order)
    for i, p in enumerate(order):
        p.receiver_id = order[(i + 1) % len(order)].id


# ---------- schemas ----------
class MeIn(BaseModel):
    participant_id: Optional[str] = Field(default=None, max_length=16)


class GroupIn(BaseModel):
    name: str = ""
    end_date: Optional[date] = None
    min_amount: Optional[Decimal] = None
    max_amount: Optional[Decimal] = None
    currency: str = ""
    participants: List[str]


class BudgetIn(BaseModel):
    min_amount: Optional[Decimal] = None
    max_amount: Optional[Decimal] = None
    currency: str = ""


class EndDateIn(BaseModel):
    end_date: Optional[date] = None


class NameIn(BaseModel):
    name: str


class WishlistIn(BaseModel):
    items: List[str]


class PushKeys(BaseModel):
    p256dh: str = Field(max_length=256)
    auth: str = Field(max_length=64)


class PushSubscribeIn(BaseModel):
    endpoint: str = Field(max_length=2048)
    keys: PushKeys
    lang: str = Field("es", pattern="^(es|en)$")  # language picked in the app: the service worker can't read it


class PushUnsubscribeIn(BaseModel):
    endpoint: str = Field(max_length=2048)


# ---------- auth ----------
@app.get("/api/config")
def public_config():
    """Lets the static frontend discover Keycloak at runtime (no rebuild to change it)."""
    return {
        "issuer": auth.ISSUER,
        "clientId": auth.CLIENT_ID,
        "pushPublicKey": push.PUBLIC_KEY if push.enabled() else None,
    }


@app.get("/api/auth/me")
def me(user: CurrentUser = Depends(auth.current_user)):
    return {"sub": user.sub, "email": user.email}


# ---------- organizer (authenticated) ----------
@app.get("/api/groups")
def list_groups(user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    groups = s.execute(select(Group).where(Group.owner_id == user.sub).order_by(Group.name)).scalars().all()
    return [_summary(g) for g in groups]


@app.post("/api/groups")
def create_group(body: GroupIn, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    _check_budget(body.min_amount, body.max_amount)
    g = Group(
        name=body.name.strip() or "Amigo secreto",
        end_date=body.end_date,
        min_amount=body.min_amount,
        max_amount=body.max_amount,
        currency=body.currency.strip()[:8],
        owner_id=user.sub,
    )
    g.participants = [Participant(name=n, position=i) for i, n in enumerate(_clean(body.participants))]
    s.add(g)
    s.commit()
    return {"id": g.id}


@app.get("/api/groups/{gid}")
def get_group(gid: str, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    return _group_view(_owned_group(s, gid, user))


@app.post("/api/groups/{gid}/participants")
def add_participant(gid: str, body: NameIn, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    name = body.name.strip()
    if not name:
        raise HTTPException(400, "empty_name")
    g = _owned_group(s, gid, user, lock=True)
    if g.drawn:
        raise HTTPException(409, "already_drawn")
    g.participants.append(Participant(name=name, position=_next_position(g)))
    s.commit()
    return _group_view(g)


@app.delete("/api/groups/{gid}/participants/{pid}")
def remove_participant(gid: str, pid: str, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    g = _owned_group(s, gid, user, lock=True)
    if g.drawn:
        raise HTTPException(409, "already_drawn")
    g.participants = [p for p in g.participants if p.id != pid]
    if g.owner_participant_id == pid:
        g.owner_participant_id = None
    s.commit()
    return _group_view(g)


@app.post("/api/groups/{gid}/draw")
def run_draw(gid: str, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    g = _owned_group(s, gid, user, lock=True)
    if g.drawn:
        raise HTTPException(409, "already_drawn")
    if len(g.participants) < 3:
        raise HTTPException(400, "min_participants")
    _draw(g.participants)
    g.drawn = True
    s.commit()
    return _group_view(g)


@app.post("/api/groups/{gid}/reset")
def reset_draw(gid: str, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    g = _owned_group(s, gid, user, lock=True)
    if g.finished:
        raise HTTPException(409, "already_finished")
    for p in g.participants:
        p.receiver_id = None
    g.drawn = False
    s.commit()
    return _group_view(g)


@app.put("/api/groups/{gid}/name")
def set_name(gid: str, body: NameIn, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    name = body.name.strip()[:200]  # matches the column length
    if not name:
        raise HTTPException(400, "empty_name")
    g = _owned_group(s, gid, user, lock=True)
    if g.finished:
        raise HTTPException(409, "already_finished")
    g.name = name
    s.commit()
    return _group_view(g)


@app.put("/api/groups/{gid}/me")
def set_me(gid: str, body: MeIn, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    """Tell the app which participant the organizer is. It can be set once and not changed afterwards."""
    g = _owned_group(s, gid, user, lock=True)
    if body.participant_id is not None and not any(p.id == body.participant_id for p in g.participants):
        raise HTTPException(404, "participant_not_found")
    # Once chosen it is final (removing that participant before the draw frees it again).
    if g.owner_participant_id and body.participant_id != g.owner_participant_id:
        raise HTTPException(409, "me_locked")
    g.owner_participant_id = body.participant_id
    s.commit()
    return _group_view(g)


@app.put("/api/groups/{gid}/end-date")
def set_end_date(gid: str, body: EndDateIn, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    g = _owned_group(s, gid, user, lock=True)
    if g.finished:
        raise HTTPException(409, "already_finished")
    g.end_date = body.end_date
    s.commit()
    return _group_view(g)


@app.put("/api/groups/{gid}/budget")
def set_budget(gid: str, body: BudgetIn, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    _check_budget(body.min_amount, body.max_amount)
    g = _owned_group(s, gid, user, lock=True)
    if g.finished:
        raise HTTPException(409, "already_finished")
    g.min_amount, g.max_amount, g.currency = body.min_amount, body.max_amount, body.currency.strip()[:8]
    s.commit()
    return _group_view(g)


@app.post("/api/groups/{gid}/finish")
def finish(gid: str, user: CurrentUser = Depends(auth.current_user), s: Session = Depends(get_session)):
    g = _owned_group(s, gid, user, lock=True)
    if not g.drawn:
        raise HTTPException(400, "not_drawn")
    if g.end_date and today() < g.end_date:
        raise HTTPException(400, "too_early")
    g.finished = True
    s.commit()
    return _group_view(g)


# ---------- participant (private link, no account) ----------
def _me(s: Session, token: str) -> Participant:
    me = s.execute(select(Participant).where(Participant.token == token)).scalar_one_or_none()
    if not me:
        raise HTTPException(404, "participant_not_found")
    return me


@app.get("/api/p/{token}")
def get_participant(token: str, s: Session = Depends(get_session)):
    me = _me(s, token)
    receiver: Optional[dict] = None
    if me.group.drawn:
        r = next((p for p in me.group.participants if p.id == me.receiver_id), None)
        if r:
            receiver = {"name": r.name, "wishlist": r.wishlist, "photos": _photo_ids(r)}
    return {
        "name": me.name,
        "group": me.group.name,
        "drawn": me.group.drawn,
        "finished": me.group.finished,
        "endDate": me.group.end_date.isoformat() if me.group.end_date else None,
        "budget": _budget(me.group),
        "wishlist": me.wishlist,
        "photos": _photo_ids(me),
        "receiver": receiver,
    }


# ---------- wish-list photos ----------
# The browser resizes each photo (max 1280 px, WebP) before uploading, so a real one weighs
# ~100-250 KB. The server only enforces the cap and checks the bytes really are an image.
MAX_PHOTO_BYTES = 400 * 1024
MAX_PHOTOS = 6


def _photo_ids(p: Participant) -> List[str]:
    return [ph.id for ph in p.photos]


def _image_type(data: bytes) -> Optional[str]:
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@app.post("/api/p/{token}/photos")
async def upload_photo(token: str, request: Request, s: Session = Depends(get_session)):
    data = b""
    async for chunk in request.stream():  # stop reading as soon as it's too big
        data += chunk
        if len(data) > MAX_PHOTO_BYTES:
            raise HTTPException(413, "photo_too_big")
    if not _image_type(data):
        raise HTTPException(415, "invalid_photo")
    me = _me(s, token)
    if me.group.finished:
        raise HTTPException(409, "already_finished")
    if len(me.photos) >= MAX_PHOTOS:
        raise HTTPException(409, "too_many_photos")
    me.photos.append(Photo(data=data))
    s.commit()
    return {"photos": _photo_ids(me)}


@app.get("/api/p/{token}/photos/{photo_id}")
def get_photo(token: str, photo_id: str, s: Session = Depends(get_session)):
    """Only the owner and whoever gives them a gift can see a photo."""
    me = _me(s, token)
    ph = s.get(Photo, photo_id)
    if not ph or ph.participant_id not in (me.id, me.receiver_id if me.group.drawn else None):
        raise HTTPException(404, "photo_not_found")
    return Response(
        ph.data,
        media_type=_image_type(ph.data) or "application/octet-stream",
        headers={"Cache-Control": "private, max-age=31536000, immutable"},  # a photo id never changes content
    )


@app.delete("/api/p/{token}/photos/{photo_id}")
def delete_photo(token: str, photo_id: str, s: Session = Depends(get_session)):
    me = _me(s, token)
    if me.group.finished:
        raise HTTPException(409, "already_finished")
    me.photos = [ph for ph in me.photos if ph.id != photo_id]
    s.commit()
    return {"photos": _photo_ids(me)}


PUSH_COOLDOWN = timedelta(seconds=int(os.environ.get("PUSH_COOLDOWN_SECONDS", "600")))  # at most one "wish list updated" push per person per window
PUSH_TEST_COOLDOWN = 20  # seconds between test notifications per participant
_last_test: dict = {}


def _giver_of(me: Participant) -> Optional[Participant]:
    if not me.group.drawn:
        return None
    return next((p for p in me.group.participants if p.receiver_id == me.id), None)


def _deliver(sub_ids: List[str], payload: dict) -> None:
    """Background task: send to each subscription and drop the ones the push service says are gone."""
    with SessionLocal() as s:
        for sub in s.execute(select(PushSubscription).where(PushSubscription.id.in_(sub_ids))).scalars().all():
            if push.send(sub.endpoint, sub.p256dh, sub.auth, {**payload, "lang": sub.lang}) is False:
                s.delete(sub)
        s.commit()


@app.put("/api/p/{token}/wishlist")
def save_wishlist(token: str, body: WishlistIn, bg: BackgroundTasks, s: Session = Depends(get_session)):
    me = _me(s, token)
    if me.group.finished:
        raise HTTPException(409, "already_finished")
    new = _clean(body.items)
    changed = new != list(me.wishlist or [])
    me.wishlist = new
    notify: Optional[tuple] = None
    giver = _giver_of(me) if (changed and new and push.enabled()) else None
    if giver and giver.push_subscriptions:
        now = datetime.now().astimezone()
        if me.last_push_at is None or now - me.last_push_at >= PUSH_COOLDOWN:
            me.last_push_at = now
            # The URL is the giver's own private link: it only ever goes to the giver's devices.
            notify = ([x.id for x in giver.push_subscriptions], {"type": "wishlist", "url": f"/p/{giver.token}"})
    s.commit()
    if notify:
        bg.add_task(_deliver, *notify)
    return {"ok": True}


@app.post("/api/p/{token}/push")
def push_subscribe(token: str, body: PushSubscribeIn, s: Session = Depends(get_session)):
    if not push.enabled():
        raise HTTPException(404, "push_disabled")
    me = _me(s, token)
    if not push.endpoint_allowed(body.endpoint):
        raise HTTPException(400, "invalid_push_endpoint")
    sub = s.execute(select(PushSubscription).where(PushSubscription.endpoint == body.endpoint)).scalar_one_or_none()
    if sub:  # same browser re-subscribing (or a shared device): move it to this person
        sub.participant_id, sub.p256dh, sub.auth, sub.lang = me.id, body.keys.p256dh, body.keys.auth, body.lang
    else:
        mine = sorted(me.push_subscriptions, key=lambda x: x.created_at)
        for old in mine[: max(0, len(mine) - push.MAX_SUBSCRIPTIONS_PER_PARTICIPANT + 1)]:
            s.delete(old)
        s.add(PushSubscription(participant_id=me.id, endpoint=body.endpoint, p256dh=body.keys.p256dh, auth=body.keys.auth, lang=body.lang))
    s.commit()
    return {"ok": True}


@app.delete("/api/p/{token}/push")
def push_unsubscribe(token: str, body: PushUnsubscribeIn, s: Session = Depends(get_session)):
    me = _me(s, token)
    for sub in me.push_subscriptions:
        if sub.endpoint == body.endpoint:
            s.delete(sub)
    s.commit()
    return {"ok": True}


@app.post("/api/p/{token}/push/test")
def push_test(token: str, bg: BackgroundTasks, s: Session = Depends(get_session)):
    """Lets a person check that notifications reach their device."""
    if not push.enabled():
        raise HTTPException(404, "push_disabled")
    me = _me(s, token)
    if not me.push_subscriptions:
        raise HTTPException(409, "no_push_subscription")
    now = time.monotonic()
    if now - _last_test.get(me.id, -1e9) < PUSH_TEST_COOLDOWN:
        raise HTTPException(429, "too_many_requests")
    _last_test[me.id] = now
    bg.add_task(_deliver, [x.id for x in me.push_subscriptions], {"type": "test", "url": f"/p/{me.token}"})
    return {"ok": True}


@app.get("/api/p/{token}/manifest.webmanifest")
def participant_manifest(token: str, s: Session = Depends(get_session)):
    """Per-person web app manifest so the installed app opens that person's own page (not the organizer login)."""
    _me(s, token)
    start = f"/p/{token}"
    return JSONResponse(
        {
            "id": start,
            "name": "Amigo secreto",
            "short_name": "Amigo secreto",
            "start_url": start,
            "scope": "/",
            "display": "standalone",
            "background_color": "#12142e",
            "theme_color": "#12142e",
            "icons": [
                {"src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png"},
                {"src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png"},
                {"src": "/icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
            ],
        },
        media_type="application/manifest+json",
        headers={"Cache-Control": "no-store"},
    )
