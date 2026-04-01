"""add location_id to users and generated_shifts table

Revision ID: a1b2c3d4e5f6
Revises: 26cf8244efaf
Create Date: 2026-04-01 12:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


# revision identifiers, used by Alembic.
revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = '26cf8244efaf'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Add location_id to users
    op.add_column('users', sa.Column('location_id', postgresql.UUID(as_uuid=True), nullable=True))
    op.create_index(op.f('ix_users_location_id'), 'users', ['location_id'], unique=False)
    op.create_foreign_key('fk_users_location_id', 'users', 'locations', ['location_id'], ['id'])

    # Create generated_shifts table
    op.create_table(
        'generated_shifts',
        sa.Column('id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('user_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('location_id', postgresql.UUID(as_uuid=True), nullable=False),
        sa.Column('week_start_date', sa.Date(), nullable=False),
        sa.Column('day_of_week', sa.Integer(), nullable=False),
        sa.Column('start_time', sa.Time(), nullable=False),
        sa.Column('end_time', sa.Time(), nullable=False),
        sa.Column('is_cross_location', sa.Boolean(), nullable=False, server_default='false'),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['location_id'], ['locations.id']),
        sa.ForeignKeyConstraint(['user_id'], ['users.id']),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'week_start_date', 'day_of_week', 'start_time', name='uq_generated_shift_slot'),
    )
    op.create_index(op.f('ix_generated_shifts_user_id'), 'generated_shifts', ['user_id'], unique=False)
    op.create_index(op.f('ix_generated_shifts_location_id'), 'generated_shifts', ['location_id'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_generated_shifts_location_id'), table_name='generated_shifts')
    op.drop_index(op.f('ix_generated_shifts_user_id'), table_name='generated_shifts')
    op.drop_table('generated_shifts')
    op.drop_constraint('fk_users_location_id', 'users', type_='foreignkey')
    op.drop_index(op.f('ix_users_location_id'), table_name='users')
    op.drop_column('users', 'location_id')
