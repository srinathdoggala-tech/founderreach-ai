"""Add FounderReach AI tables: student_profiles, startups, founder_matches, test_outbox_emails.

Revision ID: 0004_founderreach_tables
Revises: 0003_reply_followup_campaigns
Create Date: 2026-12-07
"""

from alembic import op
import sqlalchemy as sa


revision = "0004_founderreach_tables"
down_revision = "0003_reply_followup_campaigns"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())

    if "student_profiles" not in existing:
        op.create_table(
            "student_profiles",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("full_name", sa.String(), nullable=False, server_default=""),
            sa.Column("email", sa.String(), nullable=False, server_default=""),
            sa.Column("college", sa.String(), nullable=False, server_default=""),
            sa.Column("degree", sa.String(), nullable=False, server_default=""),
            sa.Column("graduation_year", sa.String(), nullable=False, server_default=""),
            sa.Column("city", sa.String(), nullable=False, server_default="Bengaluru"),
            sa.Column("target_roles", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("preferred_sectors", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("preferred_stages", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("skills", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("projects", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("github_url", sa.String(), nullable=False, server_default=""),
            sa.Column("linkedin_url", sa.String(), nullable=False, server_default=""),
            sa.Column("portfolio_url", sa.String(), nullable=False, server_default=""),
            sa.Column("availability", sa.String(), nullable=False, server_default="Immediate · 6 months internship"),
            sa.Column("bio", sa.Text(), nullable=False, server_default=""),
            sa.Column("offer_pitch", sa.Text(), nullable=False, server_default=""),
            sa.Column("tone", sa.String(), nullable=False, server_default="Concise & Technical"),
            sa.Column("signature", sa.Text(), nullable=False, server_default=""),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )

    if "startups" not in existing:
        op.create_table(
            "startups",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("name", sa.String(), nullable=False),
            sa.Column("website_url", sa.String(), nullable=False, server_default=""),
            sa.Column("sector", sa.String(), nullable=False, server_default=""),
            sa.Column("stage", sa.String(), nullable=False, server_default="Seed"),
            sa.Column("city", sa.String(), nullable=False, server_default="Bengaluru"),
            sa.Column("hiring_status", sa.String(), nullable=False, server_default="Actively Hiring Interns"),
            sa.Column("target_roles", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("tech_stack", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("summary", sa.Text(), nullable=False, server_default=""),
            sa.Column("hook", sa.Text(), nullable=False, server_default=""),
            sa.Column("founder_name", sa.String(), nullable=False, server_default=""),
            sa.Column("founder_role", sa.String(), nullable=False, server_default="Founder"),
            sa.Column("founder_email", sa.String(), nullable=False, unique=True),
            sa.Column("founder_linkedin", sa.String(), nullable=False, server_default=""),
            sa.Column("source", sa.String(), nullable=False, server_default="curated_seed"),
            sa.Column("contact_id", sa.String(), sa.ForeignKey("contacts.id"), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index("ix_startups_name", "startups", ["name"])
        op.create_index("ix_startups_founder_email", "startups", ["founder_email"])
        op.create_index("ix_startups_contact_id", "startups", ["contact_id"])

    if "founder_matches" not in existing:
        op.create_table(
            "founder_matches",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("profile_id", sa.String(), sa.ForeignKey("student_profiles.id"), nullable=False),
            sa.Column("startup_id", sa.String(), sa.ForeignKey("startups.id"), nullable=False),
            sa.Column("contact_id", sa.String(), sa.ForeignKey("contacts.id"), nullable=True),
            sa.Column("score", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("tier", sa.String(), nullable=False, server_default="explore"),
            sa.Column("reasons", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("recommended_angle", sa.Text(), nullable=False, server_default=""),
            sa.Column("status", sa.String(), nullable=False, server_default="new"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index("ix_founder_matches_profile_id", "founder_matches", ["profile_id"])
        op.create_index("ix_founder_matches_startup_id", "founder_matches", ["startup_id"])
        op.create_index("ix_founder_matches_contact_id", "founder_matches", ["contact_id"])

    if "test_outbox_emails" not in existing:
        op.create_table(
            "test_outbox_emails",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("sender", sa.String(), nullable=False, server_default=""),
            sa.Column("recipient", sa.String(), nullable=False),
            sa.Column("subject", sa.String(), nullable=False, server_default=""),
            sa.Column("body", sa.Text(), nullable=False, server_default=""),
            sa.Column("source", sa.String(), nullable=False, server_default="test_transport"),
            sa.Column("contact_id", sa.String(), nullable=True),
            sa.Column("draft_id", sa.String(), nullable=True),
            sa.Column("queue_id", sa.String(), nullable=True),
            sa.Column("provider_msg_id", sa.String(), nullable=False),
            sa.Column("status", sa.String(), nullable=False, server_default="simulated_sent"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index("ix_test_outbox_emails_recipient", "test_outbox_emails", ["recipient"])
        op.create_index("ix_test_outbox_emails_contact_id", "test_outbox_emails", ["contact_id"])
        op.create_index("ix_test_outbox_emails_provider_msg_id", "test_outbox_emails", ["provider_msg_id"])


def downgrade() -> None:
    bind = op.get_bind()
    existing = set(sa.inspect(bind).get_table_names())
    for table_name in ("test_outbox_emails", "founder_matches", "startups", "student_profiles"):
        if table_name in existing:
            op.drop_table(table_name)
