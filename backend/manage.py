"""Utilidad de administración.

Asigna a un usuario de Keycloak los grupos creados antes de existir las cuentas:

    docker compose exec backend python manage.py claim-groups <sub-de-keycloak>

El `sub` es el ID del usuario en Keycloak (Admin console > Users > pestaña Details > ID).

Genera las claves para las notificaciones push (cópialas a tu .env junto con VAPID_SUBJECT):

    docker compose run --rm --no-deps backend python manage.py gen-vapid
"""
import sys

from sqlalchemy import select

from db import Group, SessionLocal


def main() -> None:
    if len(sys.argv) == 2 and sys.argv[1] == "gen-vapid":
        import push

        for k, v in push.generate_keys().items():
            print(f"{k}={v}")
        return
    if len(sys.argv) != 3 or sys.argv[1] != "claim-groups":
        sys.exit(__doc__)
    with SessionLocal() as s:
        orphans = s.execute(select(Group).where(Group.owner_id.is_(None))).scalars().all()
        for g in orphans:
            g.owner_id = sys.argv[2]
        s.commit()
        print(f"{len(orphans)} grupo(s) sin dueño asignados.")


if __name__ == "__main__":
    main()
