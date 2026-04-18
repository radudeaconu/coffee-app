"""add demand_forecasts table

Revision ID: b2e4f9d8c3a1
Revises: a1b2c3d4e5f6
Create Date: 2026-04-18 13:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = 'b2e4f9d8c3a1'
down_revision: Union[str, None] = 'a1b2c3d4e5f6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'demand_forecasts',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('location_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('product_id', postgresql.UUID(as_uuid=True), nullable=True),
        sa.Column('target_date', sa.Date(), nullable=False),
        sa.Column('hour_slot', sa.Integer(), nullable=False),
        sa.Column('predicted_quantity', sa.Float(), nullable=False),
        sa.Column('confidence', sa.Float(), nullable=False, server_default='1.0'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['location_id'], ['locations.id']),
        sa.ForeignKeyConstraint(['product_id'], ['products.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint(
            'location_id', 'product_id', 'target_date', 'hour_slot',
            name='uq_demand_forecast_slot',
        ),
    )
    op.create_index(op.f('ix_demand_forecasts_location_id'), 'demand_forecasts', ['location_id'], unique=False)
    op.create_index(op.f('ix_demand_forecasts_product_id'), 'demand_forecasts', ['product_id'], unique=False)
    op.create_index(op.f('ix_demand_forecasts_target_date'), 'demand_forecasts', ['target_date'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_demand_forecasts_target_date'), table_name='demand_forecasts')
    op.drop_index(op.f('ix_demand_forecasts_product_id'), table_name='demand_forecasts')
    op.drop_index(op.f('ix_demand_forecasts_location_id'), table_name='demand_forecasts')
    op.drop_table('demand_forecasts')
