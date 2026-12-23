"""when a person last deleted all their steps

Revision ID: f3a92d7c5b10
Revises: e81b6f0c4a27
Create Date: 2026-12-23 21:30:00

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "f3a92d7c5b10"
down_revision: str | Sequence[str] | None = "e81b6f0c4a27"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("users", sa.Column("steps_deleted_at", sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "steps_deleted_at")
