"""add withdrawal and return fields to reservations

Revision ID: 58b57a858adc
Revises: 4ed05cb13afd
Create Date: 2026-12-02 16:38:07.422966

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Revision identifiers, used by Alembic.
revision: str = '58b57a858adc'
down_revision: Union[str, Sequence[str], None] = '4ed05cb13afd'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""

    op.add_column(
        'reservations',
        sa.Column(
            'image_return',
            sa.String(length=255),
            nullable=True
        )
    )

    op.add_column(
        'reservations',
        sa.Column(
            'obs_return',
            sa.String(length=255),
            nullable=True
        )
    )

    op.add_column(
        'reservations',
        sa.Column(
            'image_retirada',
            sa.String(length=255),
            nullable=True
        )
    )

    op.add_column(
        'reservations',
        sa.Column(
            'retirada_date',
            sa.DateTime(timezone=True),
            nullable=True
        )
    )

    op.add_column(
        'reservations',
        sa.Column(
            'obs_retirada',
            sa.String(length=255),
            nullable=True
        )
    )


def downgrade() -> None:
    """Downgrade schema."""

    with op.batch_alter_table('reservations') as batch_op:

        batch_op.drop_column('obs_retirada')

        batch_op.drop_column('retirada_date')

        batch_op.drop_column('image_retirada')

        batch_op.drop_column('obs_return')

        batch_op.drop_column('image_return')