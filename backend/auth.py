"""Authentication: validates Keycloak access tokens (OIDC, RS256) on organizer endpoints."""
import os
from dataclasses import dataclass
from typing import Optional

import jwt
from fastapi import Header, HTTPException

# Must equal the `iss` claim, i.e. the realm URL exactly as the browser reaches it.
ISSUER = os.environ["KEYCLOAK_ISSUER"].rstrip("/")
CLIENT_ID = os.environ.get("KEYCLOAK_CLIENT_ID", "amigo-web")
# Where the backend downloads the realm's public keys (may differ from ISSUER inside Docker networks).
JWKS_URL = os.environ.get("KEYCLOAK_JWKS_URL") or f"{ISSUER}/protocol/openid-connect/certs"

_jwks = jwt.PyJWKClient(JWKS_URL, cache_keys=True, lifespan=3600)


@dataclass
class CurrentUser:
    sub: str
    email: str


def current_user(authorization: Optional[str] = Header(default=None)) -> CurrentUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(401, "auth_required")
    token = authorization[7:].strip()
    try:
        key = _jwks.get_signing_key_from_jwt(token)
        claims = jwt.decode(
            token,
            key.key,
            algorithms=["RS256"],
            issuer=ISSUER,
            # Keycloak access tokens carry aud=account by default; the client is identified by `azp`.
            options={"verify_aud": False, "require": ["exp", "iss", "sub"]},
        )
    except jwt.PyJWKClientConnectionError:
        raise HTTPException(503, "keycloak_unreachable")
    except jwt.PyJWTError:
        raise HTTPException(401, "invalid_session")
    if claims.get("azp") != CLIENT_ID:
        raise HTTPException(401, "wrong_client")
    return CurrentUser(sub=claims["sub"], email=claims.get("email", ""))
