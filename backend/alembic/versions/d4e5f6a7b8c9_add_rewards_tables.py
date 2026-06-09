"""add rewards and reward_redemptions tables

Revision ID: d4e5f6a7b8c9
Revises: c3d5e7f9a2b4
Create Date: 2026-05-19 14:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy.dialects.postgresql import JSON, UUID


revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, None] = 'c3d5e7f9a2b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Create the ENUM types via raw SQL with PG's IF NOT EXISTS guard. We do
    # NOT rely on SQLAlchemy's checkfirst / create_type=False — postgresql.ENUM
    # bypasses both via its overriding _on_table_create when the type is
    # detached from MetaData (which is the case in Alembic migrations). Raw
    # DO blocks are the only fully idempotent path that survives a
    # partial-failure retry.
    op.execute(
        """
        DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'rewardkind') THEN
                CREATE TYPE rewardkind AS ENUM ('SINGLE', 'BUNDLE');
            END IF;
        END $$;
        """
    )
    op.execute(
        """
        DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'redemptionstatus') THEN
                CREATE TYPE redemptionstatus AS ENUM ('PENDING', 'APPLIED', 'EXPIRED', 'CANCELLED');
            END IF;
        END $$;
        """
    )

    # create_type=False tells the postgresql.ENUM column type NOT to emit
    # CREATE TYPE when the table is built — the types are already in place.
    reward_kind = postgresql.ENUM(
        'SINGLE', 'BUNDLE', name='rewardkind', create_type=False,
    )
    redemption_status = postgresql.ENUM(
        'PENDING', 'APPLIED', 'EXPIRED', 'CANCELLED',
        name='redemptionstatus', create_type=False,
    )

    op.create_table(
        'rewards',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('points_cost', sa.Integer(), nullable=False),
        sa.Column('kind', reward_kind, nullable=False, server_default='SINGLE'),
        sa.Column('product_ids', JSON(), nullable=True),
        sa.Column('discount_amount', sa.Numeric(10, 2), nullable=True),
        sa.Column('image_url', sa.String(length=500), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.Column('sort_order', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        'reward_redemptions',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('user_id', UUID(as_uuid=True), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('reward_id', UUID(as_uuid=True), sa.ForeignKey('rewards.id'), nullable=False),
        sa.Column('points_spent', sa.Integer(), nullable=False),
        sa.Column('status', redemption_status, nullable=False, server_default='PENDING'),
        sa.Column('code', sa.String(length=12), nullable=False, unique=True),
        sa.Column('order_id', UUID(as_uuid=True), sa.ForeignKey('orders.id'), nullable=True),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('redeemed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index('ix_reward_redemptions_user_id', 'reward_redemptions', ['user_id'])
    op.create_index('ix_reward_redemptions_reward_id', 'reward_redemptions', ['reward_id'])
    op.create_index('ix_reward_redemptions_code', 'reward_redemptions', ['code'], unique=True)


def downgrade() -> None:
    op.drop_index('ix_reward_redemptions_code', table_name='reward_redemptions')
    op.drop_index('ix_reward_redemptions_reward_id', table_name='reward_redemptions')
    op.drop_index('ix_reward_redemptions_user_id', table_name='reward_redemptions')
    op.drop_table('reward_redemptions')
    op.drop_table('rewards')
    op.execute("DROP TYPE IF EXISTS redemptionstatus")
    op.execute("DROP TYPE IF EXISTS rewardkind")
