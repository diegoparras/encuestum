"""webhooks: poder incluir en el aviso quién respondió

Revision ID: 0037_webhook_quien_respondio
Revises: 0036_sso_roles_comentarios

Apagado por defecto: los avisos que ya existen siguen saliendo sin datos de la
persona hasta que un admin lo active en cada destino.
"""

import sqlalchemy as sa
from alembic import op

revision = "0037_webhook_quien_respondio"
down_revision = "0036_sso_roles_comentarios"
branch_labels = None
depends_on = None


def _tiene() -> bool:
    insp = sa.inspect(op.get_bind())
    return "include_respondent" in {c["name"] for c in insp.get_columns("webhooks")}


def upgrade() -> None:
    if not _tiene():
        op.add_column("webhooks", sa.Column(
            "include_respondent", sa.Boolean(), nullable=False, server_default=sa.false()))


def downgrade() -> None:
    if _tiene():
        op.drop_column("webhooks", "include_respondent")
