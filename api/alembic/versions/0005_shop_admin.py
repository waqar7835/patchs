"""product markets, home page flag, description; stock reservation; payment notes

Revision ID: 0005
Revises: 0004
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("products", sa.Column("description", sa.Text(), nullable=False, server_default=""))
    op.add_column("products", sa.Column("featured", sa.Boolean(), nullable=False, server_default=sa.false()))
    # Existing products stay on sale in both countries (as before).
    op.add_column("products", sa.Column("sell_uk", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("products", sa.Column("sell_us", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("orders", sa.Column("stock_reserved", sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column("orders", sa.Column("payment_note", sa.Text(), nullable=False, server_default=""))
    op.add_column("custom_requests", sa.Column("payment_note", sa.Text(), nullable=False, server_default=""))


def downgrade() -> None:
    op.drop_column("custom_requests", "payment_note")
    op.drop_column("orders", "payment_note")
    op.drop_column("orders", "stock_reserved")
    for name in ("sell_us", "sell_uk", "featured", "description"):
        op.drop_column("products", name)
