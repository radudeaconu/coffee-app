"""add payment fields to orders

Revision ID: c3d5e7f9a2b4
Revises: b2e4f9d8c3a1
Create Date: 2026-04-19 18:30:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'c3d5e7f9a2b4'
down_revision: Union[str, None] = 'b2e4f9d8c3a1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add AWAITING_PAYMENT to the existing orderstatus enum (Postgres).
    op.execute("ALTER TYPE orderstatus ADD VALUE IF NOT EXISTS 'AWAITING_PAYMENT'")

    # Create the paymentstatus enum.
    payment_status_enum = sa.Enum(
        'PENDING', 'PAID', 'FAILED', 'REFUNDED', name='paymentstatus'
    )
    payment_status_enum.create(op.get_bind(), checkfirst=True)

    # Add new columns. Use server_default on the not-null columns so existing
    # rows get backfilled, matching the "assume prior orders were paid" stance
    # (see plan). Drop the server_default afterwards to keep model + schema
    # in sync with app-side defaults.
    op.add_column(
        'orders',
        sa.Column(
            'payment_status',
            payment_status_enum,
            nullable=False,
            server_default='PAID',
        ),
    )
    op.add_column(
        'orders',
        sa.Column('payment_intent_id', sa.String(length=255), nullable=True),
    )
    op.add_column(
        'orders',
        sa.Column(
            'amount_paid',
            sa.Numeric(10, 2),
            nullable=False,
            server_default=sa.text('0'),
        ),
    )
    op.add_column(
        'orders',
        sa.Column(
            'credit_applied',
            sa.Numeric(10, 2),
            nullable=False,
            server_default=sa.text('0'),
        ),
    )

    # Backfill amount_paid = total_amount for existing orders (treat legacy
    # orders as fully card-paid so dashboards show a sane "plătit cu cardul").
    op.execute("UPDATE orders SET amount_paid = total_amount")

    # Drop server_defaults; app-side defaults take over for new rows.
    op.alter_column('orders', 'payment_status', server_default=None)
    op.alter_column('orders', 'amount_paid', server_default=None)
    op.alter_column('orders', 'credit_applied', server_default=None)

    op.create_index(
        op.f('ix_orders_payment_intent_id'),
        'orders',
        ['payment_intent_id'],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f('ix_orders_payment_intent_id'), table_name='orders')
    op.drop_column('orders', 'credit_applied')
    op.drop_column('orders', 'amount_paid')
    op.drop_column('orders', 'payment_intent_id')
    op.drop_column('orders', 'payment_status')
    sa.Enum(name='paymentstatus').drop(op.get_bind(), checkfirst=True)
    # NOTE: Postgres doesn't support removing an enum value; AWAITING_PAYMENT
    # stays on orderstatus after downgrade. Acceptable for a dev-time downgrade.
