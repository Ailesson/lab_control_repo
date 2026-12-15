"""create waiting list table

Revision ID: 81fcdfb2adf8
Revises: 76ba1a654000
Create Date: 2026-12-07 12:55:03.737421

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# Revision identifiers, used by Alembic.

revision: str = '81fcdfb2adf8'

down_revision: Union[str, Sequence[str], None] = '76ba1a654000'

branch_labels: Union[str, Sequence[str], None] = None

depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:

    """Upgrade schema."""

    # ==========================================
    # CRIAR TABELA DA FILA DE ESPERA
    # ==========================================

    op.create_table(

        'waiting_list',

        sa.Column(
            'id',
            sa.Integer(),
            nullable=False
        ),

        sa.Column(
            'user_id',
            sa.Integer(),
            nullable=False
        ),

        sa.Column(
            'component_id',
            sa.Integer(),
            nullable=False
        ),

        sa.Column(
            'quantity',
            sa.Integer(),
            nullable=False
        ),

        sa.Column(
            'created_at',
            sa.DateTime(),
            nullable=False
        ),

        sa.Column(
            'duration_days',
            sa.Integer(),
            nullable=False
        ),

        sa.Column(
            'justificativa',
            sa.String(length=255),
            nullable=False
        ),

        sa.Column(
            'obs',
            sa.String(length=255),
            nullable=True
        ),

        sa.Column(
            'status',
            sa.String(length=20),
            nullable=False
        ),

        sa.Column(
            'notified_at',
            sa.DateTime(),
            nullable=True
        ),

        sa.Column(
            'reservation_id',
            sa.Integer(),
            nullable=True
        ),

        # ======================================
        # RESTRIÇÕES
        # ======================================

        sa.CheckConstraint(
            'duration_days BETWEEN 1 AND 7',
            name='ck_waiting_duration'
        ),

        sa.CheckConstraint(
            'quantity > 0',
            name='ck_waiting_quantity'
        ),

        # ======================================
        # CHAVES ESTRANGEIRAS
        # ======================================

        sa.ForeignKeyConstraint(
            ['component_id'],
            ['components.id']
        ),

        sa.ForeignKeyConstraint(
            ['reservation_id'],
            ['reservations.id']
        ),

        sa.ForeignKeyConstraint(
            ['user_id'],
            ['users.id']
        ),

        # ======================================
        # CHAVE PRIMÁRIA E UNICIDADE
        # ======================================

        sa.PrimaryKeyConstraint(
            'id'
        ),

        sa.UniqueConstraint(
            'reservation_id'
        )
    )

    # ==========================================
    # ÍNDICE DO ID
    # ==========================================

    op.create_index(

        op.f('ix_waiting_list_id'),

        'waiting_list',

        ['id'],

        unique=False
    )

    # ==========================================
    # IMPEDIR DUPLICIDADE NA FILA
    # ==========================================

    op.create_index(

        'uq_waiting_user_component',

        'waiting_list',

        ['user_id', 'component_id'],

        unique=True,

        sqlite_where=sa.text(
            "status = 'aguardando'"
        )
    )


def downgrade() -> None:

    """Downgrade schema."""

    # ==========================================
    # REMOVER ÍNDICES
    # ==========================================

    op.drop_index(

        'uq_waiting_user_component',

        table_name='waiting_list'
    )

    op.drop_index(

        op.f('ix_waiting_list_id'),

        table_name='waiting_list'
    )

    # ==========================================
    # REMOVER TABELA
    # ==========================================

    op.drop_table('waiting_list')