"""planks have a time and no reps

Revision ID: e81b6f0c4a27
Revises: c502065d0ada
Create Date: 2026-12-23 20:15:00

"""
from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "e81b6f0c4a27"
down_revision: str | Sequence[str] | None = "c502065d0ada"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.alter_column("exercise_checks", "reps", existing_type=sa.Integer(), nullable=True)
    op.create_check_constraint(op.f("ck_exercise_checks_held"), "exercise_checks",
                               "(exercise IN ('plank', 'side_plank')) = (reps IS NULL)")


def downgrade() -> None:
    op.drop_constraint(op.f("ck_exercise_checks_held"), "exercise_checks", type_="check")
    op.execute("DELETE FROM exercise_checks WHERE reps IS NULL")
    op.alter_column("exercise_checks", "reps", existing_type=sa.Integer(), nullable=False)
