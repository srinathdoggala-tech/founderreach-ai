"""Add reply intent, follow-up draft approval, and campaign plans.

Revision ID: 0003_reply_followup_campaigns
Revises: 0002_agent_tables
Create Date: 2026-05-23
"""

from alembic import op
import sqlalchemy as sa


revision = "0003_reply_followup_campaigns"
down_revision = "0002_agent_tables"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    columns_by_table = {table: {column["name"] for column in inspector.get_columns(table)} for table in tables}
    if "replies" in tables and "intent" not in columns_by_table["replies"]:
        op.add_column("replies", sa.Column("intent", sa.String(), nullable=True))
    if "drafts" in tables and "notes" not in columns_by_table["drafts"]:
        op.add_column("drafts", sa.Column("notes", sa.Text(), nullable=True))
    if "follow_up_sequences" in tables and "pending_draft_id" not in columns_by_table["follow_up_sequences"]:
        op.add_column("follow_up_sequences", sa.Column("pending_draft_id", sa.String(), nullable=True))
    if "campaign_plans" not in tables:
        op.create_table(
            "campaign_plans",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("goal", sa.Text(), nullable=True),
            sa.Column("target_tags", sa.String(), nullable=True),
            sa.Column("step_1_draft", sa.Text(), nullable=True),
            sa.Column("step_2_draft", sa.Text(), nullable=True),
            sa.Column("step_3_draft", sa.Text(), nullable=True),
            sa.Column("status", sa.String(), nullable=True),
            sa.Column("contacts_count", sa.Integer(), nullable=True),
            sa.Column("sent_count", sa.Integer(), nullable=True),
            sa.Column("stopped_count", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())
    if "campaign_plans" in tables:
        op.drop_table("campaign_plans")
    if "follow_up_sequences" in tables:
        cols = {col["name"] for col in inspector.get_columns("follow_up_sequences")}
        if "pending_draft_id" in cols:
            with op.batch_alter_table("follow_up_sequences") as batch_op:
                batch_op.drop_column("pending_draft_id")
    if "drafts" in tables:
        cols = {col["name"] for col in inspector.get_columns("drafts")}
        if "notes" in cols:
            with op.batch_alter_table("drafts") as batch_op:
                batch_op.drop_column("notes")
    if "replies" in tables:
        cols = {col["name"] for col in inspector.get_columns("replies")}
        if "intent" in cols:
            with op.batch_alter_table("replies") as batch_op:
                batch_op.drop_column("intent")
