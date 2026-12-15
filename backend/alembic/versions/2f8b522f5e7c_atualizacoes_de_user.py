"""atualizacoes de user

Revision ID: 2f8b522f5e7c
Revises: 81fcdfb2adf8
Create Date: 2026-12-09 17:33:28.725091

"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '2f8b522f5e7c'

down_revision: Union[str, Sequence[str], None] = '81fcdfb2adf8'

branch_labels: Union[str, Sequence[str], None] = None

depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:

    conn = op.get_bind()

    # Verificar usuários com dados obrigatórios ausentes

    quantidade = conn.execute(

        sa.text("""
            SELECT COUNT(*)
            FROM users
            WHERE cpf IS NULL
               OR matricula IS NULL
        """)

    ).scalar()

    if quantidade > 0:

        raise RuntimeError(
            f"Existem {quantidade} usuários sem CPF ou matrícula. "
            "Regularize os cadastros antes da migration."
        )

    # Verificar se a reconstrução da tabela é permitida

    if conn.exec_driver_sql("PRAGMA foreign_keys").scalar():

        raise RuntimeError(
            "A migration exige tratamento das chaves estrangeiras "
            "antes da reconstrução da tabela users."
        )

    with op.batch_alter_table("users") as batch_op:

        batch_op.alter_column(
            "cpf",
            existing_type=sa.String(11),
            existing_nullable=True,
            nullable=False
        )

        batch_op.alter_column(
            "telefone",
            existing_type=sa.String(20),
            type_=sa.String(11),
            existing_nullable=True
        )

        batch_op.alter_column(
            "matricula",
            existing_type=sa.String(20),
            type_=sa.String(8),
            existing_nullable=True,
            nullable=False
        )


def downgrade() -> None:

    conn = op.get_bind()

    if conn.exec_driver_sql("PRAGMA foreign_keys").scalar():

        raise RuntimeError(
            "Trate as chaves estrangeiras antes do downgrade."
        )

    with op.batch_alter_table("users") as batch_op:

        batch_op.alter_column(
            "cpf",
            existing_type=sa.String(11),
            nullable=True
        )

        batch_op.alter_column(
            "telefone",
            existing_type=sa.String(11),
            type_=sa.String(20),
            existing_nullable=True
        )

        batch_op.alter_column(
            "matricula",
            existing_type=sa.String(8),
            type_=sa.String(20),
            nullable=True
        )