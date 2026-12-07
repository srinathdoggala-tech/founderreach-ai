"""Add structured founder, matching, email provenance, and outreach history.

Revision ID: 0005_founderreach_features
Revises: 0004_founderreach_tables
Create Date: 2026-12-07
"""

from alembic import op
import sqlalchemy as sa


revision = "0005_founderreach_features"
down_revision = "0004_founderreach_tables"
branch_labels = None
depends_on = None


def _add_columns(table: str, columns: list[sa.Column]) -> None:
    inspector = sa.inspect(op.get_bind())
    if table not in inspector.get_table_names():
        return
    existing = {column["name"] for column in inspector.get_columns(table)}
    for column in columns:
        if column.name not in existing:
            op.add_column(table, column)


def upgrade() -> None:
    _add_columns(
        "student_profiles",
        [
            sa.Column("education_history", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("experience", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("certifications", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("career_interests", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("extraction_confidence", sa.Text(), nullable=False, server_default="{}"),
        ],
    )
    _add_columns(
        "startups",
        [
            sa.Column("source_url", sa.String(), nullable=False, server_default=""),
            sa.Column("source_urls", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("source_label", sa.String(), nullable=False, server_default=""),
            sa.Column("industry_tags", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("founder_email_confidence", sa.String(), nullable=False, server_default="unknown"),
        ],
    )
    _add_columns(
        "founder_matches",
        [
            sa.Column("match_breakdown", sa.Text(), nullable=False, server_default="{}"),
            sa.Column("matching_skills", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("matching_projects", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("missing_information", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("founder_id", sa.String(), nullable=True),
        ],
    )

    bind = op.get_bind()
    inspector = sa.inspect(bind)
    if "startups" in inspector.get_table_names():
        founder_email = next(
            (column for column in inspector.get_columns("startups") if column["name"] == "founder_email"),
            None,
        )
        if founder_email and not founder_email["nullable"]:
            with op.batch_alter_table("startups") as batch:
                batch.alter_column("founder_email", existing_type=sa.String(), nullable=True)

    existing = set(sa.inspect(bind).get_table_names())
    if "founders" not in existing:
        op.create_table(
            "founders",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("startup_id", sa.String(), sa.ForeignKey("startups.id"), nullable=False),
            sa.Column("full_name", sa.String(), nullable=False, server_default=""),
            sa.Column("role", sa.String(), nullable=False, server_default="Founder"),
            sa.Column("background", sa.Text(), nullable=False, server_default=""),
            sa.Column("experience", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("linkedin_url", sa.String(), nullable=True),
            sa.Column("profile_url", sa.String(), nullable=True),
            sa.Column("email", sa.String(), nullable=True),
            sa.Column("email_confidence", sa.String(), nullable=False, server_default="unknown"),
            sa.Column("email_source_url", sa.String(), nullable=True),
            sa.Column("source_url", sa.String(), nullable=False, server_default=""),
            sa.Column("source_urls", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index("ix_founders_startup_id", "founders", ["startup_id"])
        op.create_index("ix_founders_email", "founders", ["email"])

    if "outreach_status_events" not in existing:
        op.create_table(
            "outreach_status_events",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("match_id", sa.String(), sa.ForeignKey("founder_matches.id"), nullable=False),
            sa.Column("from_status", sa.String(), nullable=False, server_default=""),
            sa.Column("to_status", sa.String(), nullable=False),
            sa.Column("note", sa.Text(), nullable=False, server_default=""),
            sa.Column("changed_by", sa.String(), nullable=False, server_default="user"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index("ix_outreach_status_events_match_id", "outreach_status_events", ["match_id"])

    if "founder_outreach_drafts" not in existing:
        op.create_table(
            "founder_outreach_drafts",
            sa.Column("id", sa.String(), primary_key=True),
            sa.Column("profile_id", sa.String(), sa.ForeignKey("student_profiles.id"), nullable=False),
            sa.Column("startup_id", sa.String(), sa.ForeignKey("startups.id"), nullable=False),
            sa.Column("founder_id", sa.String(), sa.ForeignKey("founders.id"), nullable=True),
            sa.Column("recipient_email", sa.String(), nullable=True),
            sa.Column("subject", sa.String(), nullable=False, server_default=""),
            sa.Column("body", sa.Text(), nullable=False, server_default=""),
            sa.Column("facts_used", sa.Text(), nullable=False, server_default="[]"),
            sa.Column("needs_manual_personalization", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("reviewed", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("status", sa.String(), nullable=False, server_default="drafted"),
            sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        )
        op.create_index("ix_founder_outreach_drafts_profile_id", "founder_outreach_drafts", ["profile_id"])
        op.create_index("ix_founder_outreach_drafts_startup_id", "founder_outreach_drafts", ["startup_id"])
        op.create_index("ix_founder_outreach_drafts_founder_id", "founder_outreach_drafts", ["founder_id"])

    if "founder_matches" in set(sa.inspect(bind).get_table_names()):
        match_foreign_keys = sa.inspect(bind).get_foreign_keys("founder_matches")
        if not any("founder_id" in (foreign_key.get("constrained_columns") or []) for foreign_key in match_foreign_keys):
            with op.batch_alter_table("founder_matches") as batch:
                batch.create_foreign_key("fk_founder_matches_founder_id", "founders", ["founder_id"], ["id"])
    match_indexes = {index["name"] for index in sa.inspect(bind).get_indexes("founder_matches")}
    if "ix_founder_matches_founder_id" not in match_indexes:
        op.create_index("ix_founder_matches_founder_id", "founder_matches", ["founder_id"])


def downgrade() -> None:
    bind = op.get_bind()
    tables = set(sa.inspect(bind).get_table_names())
    for name in ("founder_outreach_drafts", "outreach_status_events"):
        if name in tables:
            op.drop_table(name)

    for table, columns in {
        "founder_matches": ("founder_id", "missing_information", "matching_projects", "matching_skills", "match_breakdown"),
        "startups": ("founder_email_confidence", "industry_tags", "source_label", "source_urls", "source_url"),
        "student_profiles": ("extraction_confidence", "career_interests", "certifications", "experience", "education_history"),
    }.items():
        if table not in set(sa.inspect(bind).get_table_names()):
            continue
        insp = sa.inspect(bind)
        existing = {column["name"] for column in insp.get_columns(table)}
        existing_indexes = {idx["name"] for idx in insp.get_indexes(table)}
        existing_fks = {fk["name"] for fk in insp.get_foreign_keys(table) if fk.get("name")}
        with op.batch_alter_table(table) as batch:
            if table == "founder_matches":
                if "ix_founder_matches_founder_id" in existing_indexes:
                    batch.drop_index("ix_founder_matches_founder_id")
                if "fk_founder_matches_founder_id" in existing_fks:
                    batch.drop_constraint("fk_founder_matches_founder_id", type_="foreignkey")
            for column in columns:
                if column in existing:
                    batch.drop_column(column)
    if "founders" in set(sa.inspect(bind).get_table_names()):
        op.drop_table("founders")
