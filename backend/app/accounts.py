"""Account/organization helpers shared by the auth and org routers."""

import uuid
from typing import Optional

from fastapi import HTTPException, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlmodel import select

from app.config import get_settings
from app.models import (
    Membership,
    Organization,
    User,
    ROLE_OWNER,
)
from app.schemas_auth import MeOut, OrgOut, UserOut
from app.security import create_session_token, hash_password


async def get_user_by_email(session: AsyncSession, email: str) -> Optional[User]:
    email = email.strip().lower()
    return (
        await session.scalars(select(User).where(User.email == email))
    ).first()


def revoke_sessions(user: User) -> None:
    """Cierra todas las sesiones de la cuenta e invalida los enlaces de
    contraseña que ya se mandaron. Falta el commit."""
    user.session_epoch = (user.session_epoch or 0) + 1


def claim_unverified(user: User) -> None:
    """Un proveedor de identidad acaba de probar que este email es de quien
    entra, y la cuenta existía SIN verificar: la pudo crear otra persona con un
    email ajeno. Se le corta el acceso (contraseña y sesiones) antes de
    entregársela a su dueño. Falta el commit."""
    import secrets as _secrets

    if user.email_verified:
        return
    user.password_hash = hash_password(_secrets.token_urlsafe(32))
    user.email_verified = True
    revoke_sessions(user)


async def create_account(
    session: AsyncSession,
    *,
    email: str,
    password: str,
    name: Optional[str],
    org_name: Optional[str],
) -> tuple[User, Organization]:
    email = email.strip().lower()
    if await get_user_by_email(session, email):
        raise HTTPException(status_code=409, detail="Ese email ya está registrado")

    user = User(email=email, name=(name or None), password_hash=hash_password(password))
    session.add(user)
    await session.flush()

    label = (org_name or "").strip() or (
        f"Espacio de {name.strip()}" if name and name.strip() else "Mi espacio"
    )
    org = Organization(name=label)
    session.add(org)
    await session.flush()

    session.add(Membership(user_id=user.id, org_id=org.id, role=ROLE_OWNER))
    await session.commit()
    await session.refresh(user)
    await session.refresh(org)
    return user, org


async def find_or_create_federated_user(
    session: AsyncSession,
    *,
    email: str,
    name: Optional[str],
    is_admin: bool = False,
) -> tuple[User, uuid.UUID]:
    """Identidad federada (Lockatus): busca al usuario por email o lo crea con su
    organización por defecto (como el registro). El hub es la fuente de verdad de
    la identidad; las orgs/roles internos siguen manejándose en Encuestum. Devuelve
    (user, org_id_activa)."""
    import secrets as _secrets

    email = email.strip().lower()
    user = await get_user_by_email(session, email)
    if user is None:
        # Sin contraseña usable: el login local no aplica a cuentas federadas. El
        # email lo dio por verificado el hub.
        user = User(
            email=email,
            name=(name or None),
            password_hash=hash_password(_secrets.token_urlsafe(32)),
            email_verified=True,
        )
        if is_admin:
            user.is_superadmin = True
        session.add(user)
        await session.flush()

        label = f"Espacio de {name.strip()}" if name and name.strip() else "Mi espacio"
        org = Organization(name=label)
        session.add(org)
        await session.flush()
        session.add(Membership(user_id=user.id, org_id=org.id, role=ROLE_OWNER))
        await session.commit()
        await session.refresh(user)
        return user, org.id

    if not user.email_verified:
        claim_unverified(user)
        session.add(user)
        await session.commit()
    # Usuario existente: promovemos a superadmin si el hub lo indica (idempotente).
    if is_admin and not user.is_superadmin:
        user.is_superadmin = True
        session.add(user)
        await session.commit()
    first = (
        await session.scalars(
            select(Membership).where(Membership.user_id == user.id).order_by(Membership.created_at.asc())
        )
    ).first()
    if first is None:
        # Cuenta sin org (raro): le creamos una por defecto.
        org = Organization(name="Mi espacio")
        session.add(org)
        await session.flush()
        session.add(Membership(user_id=user.id, org_id=org.id, role=ROLE_OWNER))
        await session.commit()
        return user, org.id
    return user, first.org_id


async def build_me(session: AsyncSession, user: User, active_org_id: uuid.UUID) -> MeOut:
    rows = (
        await session.execute(
            select(Membership, Organization)
            .join(Organization, Organization.id == Membership.org_id)
            .where(Membership.user_id == user.id)
            .order_by(Membership.created_at.asc())
        )
    ).all()
    orgs = [
        OrgOut(
            id=org.id, name=org.name, slug=org.slug, role=m.role,
            subdomain=org.subdomain, logo=org.logo, created_at=org.created_at,
        )
        for (m, org) in rows
    ]
    settings = get_settings()
    from app.deps import is_superadmin

    is_super = is_superadmin(user)
    return MeOut(
        user=UserOut(
            id=user.id, email=user.email, name=user.name,
            is_superadmin=is_super, created_at=user.created_at,
        ),
        orgs=orgs,
        active_org_id=active_org_id,
        base_domain=settings.base_domain,
    )


def set_session_cookies(response: Response, user: User, org_id: uuid.UUID) -> None:
    s = get_settings()
    token = create_session_token(user.id, user.session_epoch or 0)
    max_age = s.session_ttl_days * 24 * 3600
    response.set_cookie(
        s.session_cookie, token, max_age=max_age, httponly=True,
        secure=s.cookie_secure, samesite=s.cookie_samesite, path="/",
    )
    set_org_cookie(response, org_id)


def set_org_cookie(response: Response, org_id: uuid.UUID) -> None:
    s = get_settings()
    max_age = s.session_ttl_days * 24 * 3600
    # Not httponly: the frontend reads it to know the active org. It carries no
    # secret — server always re-validates membership.
    response.set_cookie(
        s.org_cookie, str(org_id), max_age=max_age, httponly=False,
        secure=s.cookie_secure, samesite=s.cookie_samesite, path="/",
    )


def clear_session_cookies(response: Response) -> None:
    s = get_settings()
    response.delete_cookie(s.session_cookie, path="/")
    response.delete_cookie(s.org_cookie, path="/")
