"""Explicit table grants for projects with automatic Data API grants disabled."""
from alembic import op

revision = "0002_api_grants"
down_revision = "0001_sender"


def upgrade():
    op.execute("GRANT USAGE ON SCHEMA public TO authenticated, service_role")
    for table in ["family_members", "voice_messages", "audio_assets", "date_expressions",
                  "processing_jobs", "idempotency_records"]:
        op.execute(f"REVOKE ALL ON public.{table} FROM anon")
        op.execute(f"GRANT SELECT ON public.{table} TO authenticated")
        op.execute(f"GRANT ALL ON public.{table} TO service_role")


def downgrade():
    raise RuntimeError("Access changes require a separately reviewed migration.")
