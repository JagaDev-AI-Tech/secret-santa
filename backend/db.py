import os
import secrets
from datetime import date, datetime
from decimal import Decimal
from typing import Iterator, List, Optional

from sqlalchemy import Boolean, Date, DateTime, ForeignKey, LargeBinary, Numeric, String, create_engine
from sqlalchemy.dialects.postgresql import ARRAY
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, relationship, sessionmaker

DATABASE_URL = os.environ["DATABASE_URL"]  # e.g. postgresql+psycopg://user:pass@db:5432/amigo

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(engine, expire_on_commit=False)


def get_session() -> Iterator[Session]:
    with SessionLocal() as session:
        yield session


def _hex(n: int):
    return lambda: secrets.token_hex(n)


class Base(DeclarativeBase):
    pass


class Group(Base):
    __tablename__ = "groups"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=_hex(4))
    # Keycloak subject (`sub`) of the organizer. Null only for groups created before accounts existed.
    owner_id: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    name: Mapped[str] = mapped_column(String(200))
    drawn: Mapped[bool] = mapped_column(Boolean, default=False)
    end_date: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    min_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(12, 2), nullable=True)
    max_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(12, 2), nullable=True)
    currency: Mapped[str] = mapped_column(String(8), default="", server_default="")
    finished: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    # The participant the organizer plays in this group (so they can see their own secret friend in the admin page).
    owner_participant_id: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    participants: Mapped[List["Participant"]] = relationship(
        back_populates="group", cascade="all, delete-orphan", order_by="Participant.position"
    )


class Participant(Base):
    __tablename__ = "participants"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=_hex(4))
    group_id: Mapped[str] = mapped_column(ForeignKey("groups.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True, default=_hex(16))
    wishlist: Mapped[List[str]] = mapped_column(ARRAY(String), default=list)
    receiver_id: Mapped[Optional[str]] = mapped_column(String(16), nullable=True)
    position: Mapped[int] = mapped_column(default=0)
    # Last time this person's wish-list change was pushed to whoever gives them a gift (rate limit).
    last_push_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    group: Mapped[Group] = relationship(back_populates="participants")
    push_subscriptions: Mapped[List["PushSubscription"]] = relationship(
        back_populates="participant", cascade="all, delete-orphan"
    )
    photos: Mapped[List["Photo"]] = relationship(
        back_populates="participant", cascade="all, delete-orphan", order_by="Photo.created_at"
    )


class Photo(Base):
    """A wish-list reference photo. The browser shrinks it to a small WebP before uploading."""

    __tablename__ = "photos"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=_hex(8))
    participant_id: Mapped[str] = mapped_column(ForeignKey("participants.id", ondelete="CASCADE"), index=True)
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now().astimezone())
    participant: Mapped[Participant] = relationship(back_populates="photos")


class PushSubscription(Base):
    """A browser/device that wants Web Push notifications for one participant."""

    __tablename__ = "push_subscriptions"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=_hex(8))
    participant_id: Mapped[str] = mapped_column(ForeignKey("participants.id", ondelete="CASCADE"), index=True)
    endpoint: Mapped[str] = mapped_column(String(2048), unique=True)
    p256dh: Mapped[str] = mapped_column(String(256))
    auth: Mapped[str] = mapped_column(String(64))
    lang: Mapped[str] = mapped_column(String(5), default="es", server_default="es")  # language chosen in the app
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now().astimezone())
    participant: Mapped[Participant] = relationship(back_populates="push_subscriptions")
