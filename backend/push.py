"""Web Push (VAPID). Optional: if the VAPID_* variables are missing, the feature is simply off.

Security notes
- The server POSTs to a URL chosen by the client (the subscription endpoint). To keep that from being
  used to reach internal services (SSRF) we only accept real push services over HTTPS and never
  follow redirects.
- Payloads carry no names: they show up on lock screens.
"""
import base64
import json
import logging
import os
from typing import Optional
from urllib.parse import urlparse

import requests
from py_vapid import Vapid02
from pywebpush import WebPushException, webpush

log = logging.getLogger("push")

PUBLIC_KEY = os.environ.get("VAPID_PUBLIC_KEY", "").strip()
PRIVATE_KEY = os.environ.get("VAPID_PRIVATE_KEY", "").strip()
SUBJECT = os.environ.get("VAPID_SUBJECT", "").strip()  # https://your-site or mailto:you@example.com

# Push services used by browsers (Chrome/Brave/Edge/Opera, Firefox, Safari, Windows).
_ALLOWED_SUFFIXES = (
    ".push.services.mozilla.com",
    ".push.apple.com",
    ".notify.windows.com",
)
_ALLOWED_EXACT = (
    "fcm.googleapis.com",
    "android.googleapis.com",
    "updates.push.services.mozilla.com",
    "web.push.apple.com",
)

MAX_SUBSCRIPTIONS_PER_PARTICIPANT = 5


def enabled() -> bool:
    return bool(PUBLIC_KEY and PRIVATE_KEY and SUBJECT)


def endpoint_allowed(endpoint: str) -> bool:
    try:
        u = urlparse(endpoint)
        host, port = (u.hostname or "").lower(), u.port
    except ValueError:
        return False
    if u.scheme != "https" or u.username or u.password or port not in (None, 443) or not host:
        return False
    return host in _ALLOWED_EXACT or host.endswith(_ALLOWED_SUFFIXES)


def _vapid() -> Vapid02:
    return Vapid02.from_raw(PRIVATE_KEY.encode())  # from_raw takes the url-safe base64 text and decodes it itself


def generate_keys() -> dict:
    """New VAPID key pair as url-safe base64 (public = applicationServerKey for the browser)."""
    from cryptography.hazmat.primitives import serialization

    v = Vapid02()
    v.generate_keys()
    raw_private = v.private_key.private_numbers().private_value.to_bytes(32, "big")
    raw_public = v.public_key.public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    b64 = lambda b: base64.urlsafe_b64encode(b).rstrip(b"=").decode()
    return {"VAPID_PUBLIC_KEY": b64(raw_public), "VAPID_PRIVATE_KEY": b64(raw_private)}


class _NoRedirectSession(requests.Session):
    def post(self, *args, **kwargs):
        kwargs["allow_redirects"] = False
        return super().post(*args, **kwargs)


def send(endpoint: str, p256dh: str, auth: str, payload: dict) -> Optional[bool]:
    """Send one notification. True = delivered, False = subscription is gone (delete it), None = try later."""
    if not enabled() or not endpoint_allowed(endpoint):
        return False
    try:
        webpush(
            subscription_info={"endpoint": endpoint, "keys": {"p256dh": p256dh, "auth": auth}},
            data=json.dumps(payload),
            vapid_private_key=_vapid(),
            vapid_claims={"sub": SUBJECT},
            ttl=24 * 3600,
            timeout=10,
            requests_session=_NoRedirectSession(),
        )
        return True
    except WebPushException as e:
        status = getattr(e.response, "status_code", None)
        if status in (404, 410):
            return False
        log.warning("push failed (%s): %s", status, str(e)[:200])
        return None
    except Exception as e:  # network errors, bad keys...
        log.warning("push error: %s", str(e)[:200])
        return None
