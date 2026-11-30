# 🎁 Amigo secreto (Secret Santa)

App web para organizar un amigo secreto: se ingresan los participantes, se hace el sorteo y cada persona ve a quién le regala y su lista de deseos.

- **Frontend:** React + Vite, servido por nginx (`frontend/`)
- **Backend:** Python + FastAPI + SQLAlchemy (`backend/`)
- **Base de datos:** PostgreSQL
- Todo corre con Docker Compose.

## Autenticación (Keycloak)

Los **organizadores** inician sesión con Keycloak (OIDC, Authorization Code + PKCE). Los **participantes** no necesitan cuenta: entran con su link privado.

En tu Keycloak crea un cliente **público** con *Standard flow* activado y PKCE `S256`:

- Valid redirect URIs: `https://tu-dominio/*`
- Valid post logout redirect URIs: `https://tu-dominio/*`
- Web origins: `https://tu-dominio`

Quién puede crear grupos lo decides en el realm: desactiva *User registration* y crea tú los usuarios.

## Uso

```bash
cp .env.example .env      # define POSTGRES_PASSWORD, KEYCLOAK_ISSUER y KEYCLOAK_CLIENT_ID
docker compose up -d --build
```

Abre http://localhost:8080 (o el `APP_PORT` que pongas en `.env`).

### Probar en local con un Keycloak de desarrollo

```bash
# en .env: KEYCLOAK_ISSUER=http://127.0.0.1:8180/realms/amigo
#          KEYCLOAK_JWKS_URL=http://keycloak:8080/realms/amigo/protocol/openid-connect/certs
docker compose --profile dev up -d --build
```

Levanta Keycloak en http://127.0.0.1:8180 (usa 127.0.0.1 y no localhost: las cookies de localhost se comparten entre puertos y chocarían con otros Keycloak locales) con el realm de `keycloak/realm-amigo.json` y un usuario `dev@example.com` / `dev`. **Es solo para desarrollo**: no lo uses en producción.

### Grupos creados antes de tener cuentas

Quedan sin dueño y nadie los ve. Para asignarlos a un usuario (su ID está en Keycloak > Users > Details):

```bash
docker compose exec backend python manage.py claim-groups <id-del-usuario>
```

Los datos viven en el volumen Docker `pgdata`; sobreviven a reinicios. Para borrarlo todo: `docker compose down -v`.

## Cómo funciona

1. El organizador inicia sesión, crea el grupo y lo administra desde "Mis grupos" en cualquier dispositivo.
2. Cada participante tiene un link privado; no hay cuentas ni contraseñas.
3. El sorteo arma un ciclo único: nadie se regala a sí mismo ni hay parejas cerradas. Mínimo 3 participantes.
4. Cada persona edita su lista de deseos y ve a quién le regala y la lista de esa persona.
5. La página del organizador no muestra quién le regala a quién.

## Seguridad

- No hay secretos en el repositorio: contraseñas y URLs se definen en `.env` (ignorado por git).
- El backend valida la firma, el emisor y el cliente de cada token de Keycloak, y cada organizador solo accede a sus grupos.
- Postgres no se expone fuera de la red de Docker.
- Los links son tokens aleatorios de 128 bits: quien tenga el link tiene acceso, así que compártelos de forma privada.
- Si lo publicas en internet, ponlo detrás de HTTPS (por ejemplo con un proxy inverso como Caddy o Traefik).
