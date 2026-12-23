"""requests for a reward

Revision ID: a4c81e5f2d63
Revises: f3a92d7c5b10
Create Date: 2026-12-24 10:00:00

"""
from collections.abc import Sequence

import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

from alembic import op

revision: str = "a4c81e5f2d63"
down_revision: str | Sequence[str] | None = "f3a92d7c5b10"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "reward_requests",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("client_id", sa.Uuid(), nullable=False),
        sa.Column("pesos", sa.Integer(), nullable=False),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("status", sa.String(), nullable=False),
        sa.Column("asked_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("note", sa.String(length=200), nullable=True),
        sa.Column("proof", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("qr", sa.LargeBinary(), nullable=True),
        sa.Column("emailed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("status IN ('asked', 'paid', 'refused', 'cancelled')",
                           name=op.f("ck_reward_requests_status")),
        sa.CheckConstraint("pesos IN (50, 100, 200)", name=op.f("ck_reward_requests_pesos")),
        sa.CheckConstraint("points > 0", name=op.f("ck_reward_requests_points")),
        sa.CheckConstraint("status = 'asked' OR qr IS NULL", name=op.f("ck_reward_requests_qr")),
        sa.CheckConstraint("(status = 'asked') = (decided_at IS NULL)", name=op.f("ck_reward_requests_decided")),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], name=op.f("fk_reward_requests_user_id"),
                                ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_reward_requests")),
        sa.UniqueConstraint("user_id", "client_id", name=op.f("uq_reward_requests_user_id_client_id")),
    )
    op.create_index(op.f("ix_reward_requests_user_id"), "reward_requests", ["user_id"])
    op.create_index(op.f("ix_reward_requests_asked_at"), "reward_requests", ["asked_at"])
    op.create_index("uq_reward_requests_open", "reward_requests", ["user_id"], unique=True,
                    postgresql_where=sa.text("status = 'asked'"))


def downgrade() -> None:
    op.drop_table("reward_requests")
