"""add rewards and reward_redemptions tables

Revision ID: d4e5f6a7b8c9
Revises: c3d5e7f9a2b4
Create Date: 2026-05-19 14:45:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import JSON, UUID


revision: str = 'd4e5f6a7b8c9'
down_revision: Union[str, None] = 'c3d5e7f9a2b4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # create_type=False so SQLAlchemy doesn't auto-emit CREATE TYPE again when
    # the table columns reference these enums — we create them explicitly with
    # checkfirst=True below. Without this guard, a partial-failure re-run
    # (or a hand-created type) trips a DuplicateObjectError mid-migration.
    reward_kind = sa.Enum('SINGLE', 'BUNDLE', name='rewardkind', create_type=False)
    sa.Enum('SINGLE', 'BUNDLE', name='rewardkind').create(op.get_bind(), checkfirst=True)

    redemption_status = sa.Enum(
        'PENDING', 'APPLIED', 'EXPIRED', 'CANCELLED',
        name='redemptionstatus', create_type=False,
    )
    sa.Enum(
        'PENDING', 'APPLIED', 'EXPIRED', 'CANCELLED', name='redemptionstatus'
    ).create(op.get_bind(), checkfirst=True)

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
    sa.Enum(name='redemptionstatus').drop(op.get_bind(), checkfirst=True)
    sa.Enum(name='rewardkind').drop(op.get_bind(), checkfirst=True)
