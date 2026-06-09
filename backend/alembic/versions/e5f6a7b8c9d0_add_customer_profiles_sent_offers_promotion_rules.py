"""add customer_profiles, sent_offers and promotion_rules

These three tables had model classes (customer_profile.py, sent_offer.py,
promotion_rule.py) and were used in tests via Base.metadata.create_all,
but no Alembic migration was ever generated for them — so on the production
database they were missing entirely.

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-06-09 17:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
from sqlalchemy.dialects.postgresql import JSON, UUID


revision: str = 'e5f6a7b8c9d0'
down_revision: Union[str, None] = 'd4e5f6a7b8c9'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ----- offertype enum (used by sent_offers.offer_type) -----
    # Same raw-SQL DO block pattern as d4e5f6a7b8c9 to stay idempotent under
    # partial-failure retries — postgresql.ENUM ignores create_type=False in
    # its overriding _on_table_create hook.
    op.execute(
        """
        DO $$ BEGIN
            IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'offertype') THEN
                CREATE TYPE offertype AS ENUM ('WELCOME_BACK', 'LOYALTY_REWARD', 'HAPPY_HOUR', 'UPSELL');
            END IF;
        END $$;
        """
    )
    offer_type_enum = postgresql.ENUM(
        'WELCOME_BACK', 'LOYALTY_REWARD', 'HAPPY_HOUR', 'UPSELL',
        name='offertype', create_type=False,
    )

    # ----- customer_profiles -----
    op.create_table(
        'customer_profiles',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column('user_id', UUID(as_uuid=True), nullable=False),
        sa.Column('favorite_product_ids', JSON(), nullable=True),
        sa.Column('favorite_category', sa.String(length=100), nullable=True),
        sa.Column('preferred_hour_start', sa.Integer(), nullable=True),
        sa.Column('preferred_hour_end', sa.Integer(), nullable=True),
        sa.Column('preferred_days', JSON(), nullable=True),
        sa.Column('avg_order_value', sa.Float(), nullable=True),
        sa.Column('total_orders', sa.Integer(), nullable=False, server_default='0'),
        sa.Column('total_spent', sa.Float(), nullable=False, server_default='0'),
        sa.Column('visit_frequency_days', sa.Float(), nullable=True),
        sa.Column('last_order_date', sa.DateTime(timezone=True), nullable=True),
        sa.Column('churn_risk_score', sa.Float(), nullable=False, server_default='0'),
        sa.Column('segment_label', sa.String(length=255), nullable=True),
        sa.Column(
            'updated_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.UniqueConstraint('user_id', name='uq_customer_profile_user'),
    )
    op.create_index(
        'ix_customer_profiles_user_id', 'customer_profiles', ['user_id']
    )

    # ----- sent_offers -----
    op.create_table(
        'sent_offers',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column(
            'user_id',
            UUID(as_uuid=True),
            sa.ForeignKey('users.id'),
            nullable=False,
        ),
        sa.Column('offer_type', offer_type_enum, nullable=False),
        sa.Column('message_text', sa.Text(), nullable=False),
        sa.Column('discount_percent', sa.Integer(), nullable=True),
        sa.Column(
            'product_id',
            UUID(as_uuid=True),
            sa.ForeignKey('products.id'),
            nullable=True,
        ),
        sa.Column(
            'sent_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('redeemed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column(
            'redeemed_order_id',
            UUID(as_uuid=True),
            sa.ForeignKey('orders.id'),
            nullable=True,
        ),
    )
    op.create_index('ix_sent_offers_user_id', 'sent_offers', ['user_id'])

    # ----- promotion_rules -----
    op.create_table(
        'promotion_rules',
        sa.Column('id', UUID(as_uuid=True), primary_key=True),
        sa.Column(
            'location_id',
            UUID(as_uuid=True),
            sa.ForeignKey('locations.id'),
            nullable=True,
        ),
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('discount_percent', sa.Integer(), nullable=False),
        sa.Column('applicable_product_ids', JSON(), nullable=True),
        sa.Column('start_hour', sa.Integer(), nullable=False),
        sa.Column('end_hour', sa.Integer(), nullable=False),
        sa.Column('days_of_week', JSON(), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column('auto_suggested', sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column(
            'created_by',
            UUID(as_uuid=True),
            sa.ForeignKey('users.id'),
            nullable=False,
        ),
        sa.Column(
            'created_at',
            sa.DateTime(timezone=True),
            nullable=False,
            server_default=sa.func.now(),
        ),
    )
    op.create_index(
        'ix_promotion_rules_location_id', 'promotion_rules', ['location_id']
    )


def downgrade() -> None:
    op.drop_index('ix_promotion_rules_location_id', table_name='promotion_rules')
    op.drop_table('promotion_rules')

    op.drop_index('ix_sent_offers_user_id', table_name='sent_offers')
    op.drop_table('sent_offers')

    op.drop_index('ix_customer_profiles_user_id', table_name='customer_profiles')
    op.drop_table('customer_profiles')

    op.execute("DROP TYPE IF EXISTS offertype")
