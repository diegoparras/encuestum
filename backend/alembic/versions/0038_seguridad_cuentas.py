"""cuentas: sesiones que se pueden cerrar y dominios de SSO probados

Revision ID: 0038_seguridad_cuentas
Revises: 0037_webhook_quien_respondio

* `users.session_epoch`: viaja en la sesión; al subirlo se cierran todas.
* `org_sso.verified_domains`: arranca vacío a propósito. Un dominio cargado antes
  nunca se probó, así que su SSO queda en pausa hasta probarlo (y mientras tanto
  se entra con contraseña).
"""

import sqlalchemy as sa
from alembic import op

revision = "0038_seguridad_cuentas"
down_revision = "0037_webhook_quien_respondio"
branch_labels = None
depends_on = None


def _tiene(tabla: str, columna: str) -> bool:
    insp = sa.inspect(op.get_bind())
    return columna in {c["name"] for c in insp.get_columns(tabla)}


def upgrade() -> None:
    if not _tiene("users", "session_epoch"):
        op.add_column("users", sa.Column("session_epoch", sa.Integer(), nullable=False, server_default="0"))
    if not _tiene("org_sso", "verified_domains"):
        op.add_column("org_sso", sa.Column("verified_domains", sa.JSON(), nullable=False, server_default="[]"))


def downgrade() -> None:
    if _tiene("org_sso", "verified_domains"):
        op.drop_column("org_sso", "verified_domains")
    if _tiene("users", "session_epoch"):
        op.drop_column("users", "session_epoch")
