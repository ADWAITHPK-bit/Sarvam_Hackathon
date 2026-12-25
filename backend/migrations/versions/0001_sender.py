"""Sender recording, review and durable processing jobs."""
from alembic import op

revision = "0001_sender"
down_revision = None


def upgrade():
    # Frozen DDL: later model changes require new migration revisions.
    op.execute('CREATE TABLE family_members (\n\tid UUID NOT NULL, \n\towner_id UUID NOT NULL, \n\tname VARCHAR(80) NOT NULL, \n\trelationship VARCHAR(40) NOT NULL, \n\tnative_language VARCHAR(10) NOT NULL, \n\tform_of_address VARCHAR(80) NOT NULL, \n\tphone_number VARCHAR(30), \n\tcreated_at TIMESTAMP WITH TIME ZONE NOT NULL, \n\tPRIMARY KEY (id)\n)')
    op.execute('CREATE INDEX ix_family_members_owner_id ON family_members (owner_id)')
    op.execute('CREATE TABLE idempotency_records (\n\towner_id UUID NOT NULL, \n\troute VARCHAR(200) NOT NULL, \n\tkey UUID NOT NULL, \n\tfingerprint VARCHAR(64) NOT NULL, \n\tresponse JSONB NOT NULL, \n\texpires_at TIMESTAMP WITH TIME ZONE NOT NULL, \n\tPRIMARY KEY (owner_id, route, key)\n)')
    op.execute('CREATE TABLE voice_messages (\n\tid UUID NOT NULL, \n\towner_id UUID NOT NULL, \n\tfamily_member_id UUID NOT NULL, \n\trevision INTEGER NOT NULL, \n\treview_state VARCHAR(24) NOT NULL, \n\tpayload JSONB NOT NULL, \n\tcreated_at TIMESTAMP WITH TIME ZONE NOT NULL, \n\tPRIMARY KEY (id), \n\tFOREIGN KEY(family_member_id) REFERENCES family_members (id)\n)')
    op.execute('CREATE INDEX ix_voice_messages_owner_id ON voice_messages (owner_id)')
    op.execute('CREATE TABLE audio_assets (\n\tid UUID NOT NULL, \n\towner_id UUID NOT NULL, \n\tmessage_id UUID NOT NULL, \n\tpath TEXT NOT NULL, \n\tcontent_type VARCHAR(80) NOT NULL, \n\tPRIMARY KEY (id), \n\tFOREIGN KEY(message_id) REFERENCES voice_messages (id) ON DELETE CASCADE, \n\tUNIQUE (path)\n)')
    op.execute('CREATE INDEX ix_audio_assets_owner_id ON audio_assets (owner_id)')
    op.execute('CREATE TABLE date_expressions (\n\tid UUID NOT NULL, \n\tmessage_id UUID NOT NULL, \n\trevision INTEGER NOT NULL, \n\tpayload JSONB NOT NULL, \n\tPRIMARY KEY (id), \n\tFOREIGN KEY(message_id) REFERENCES voice_messages (id) ON DELETE CASCADE\n)')
    op.execute('CREATE INDEX ix_date_expressions_message_id ON date_expressions (message_id)')
    op.execute('CREATE TABLE processing_jobs (\n\tid UUID NOT NULL, \n\towner_id UUID NOT NULL, \n\tmessage_id UUID NOT NULL, \n\trevision INTEGER NOT NULL, \n\tkind VARCHAR(32) NOT NULL, \n\tstate VARCHAR(16) NOT NULL, \n\tstage VARCHAR(32) NOT NULL, \n\tattempt INTEGER NOT NULL, \n\tpayload JSONB NOT NULL, \n\terror JSONB, \n\tlease_owner UUID, \n\tlease_expires_at TIMESTAMP WITH TIME ZONE, \n\tcreated_at TIMESTAMP WITH TIME ZONE NOT NULL, \n\tPRIMARY KEY (id), \n\tFOREIGN KEY(message_id) REFERENCES voice_messages (id) ON DELETE CASCADE\n)')
    op.execute('CREATE INDEX ix_processing_jobs_owner_id ON processing_jobs (owner_id)')
    op.execute("CREATE UNIQUE INDEX one_active_message_job ON processing_jobs (message_id) WHERE state IN ('queued', 'running')")
    # Only the backend writes. Authenticated owners may read their own rows.
    for table in ["family_members", "voice_messages", "audio_assets", "processing_jobs", "idempotency_records"]:
        op.execute(f'ALTER TABLE public.{table} ENABLE ROW LEVEL SECURITY')
        op.execute(f'CREATE POLICY owner_read ON public.{table} FOR SELECT TO authenticated USING (owner_id = auth.uid())')
    op.execute('ALTER TABLE public.date_expressions ENABLE ROW LEVEL SECURITY')
    op.execute('''CREATE POLICY owner_read ON public.date_expressions FOR SELECT TO authenticated
        USING (EXISTS (SELECT 1 FROM public.voice_messages m WHERE m.id = message_id AND m.owner_id = auth.uid()))''')
    # Private bucket; no browser storage policies. The authenticated API proxies playback.
    op.execute("INSERT INTO storage.buckets (id, name, public, file_size_limit) VALUES ('family-audio', 'family-audio', false, 10485760) ON CONFLICT (id) DO NOTHING")


def downgrade():
    raise RuntimeError("Destructive downgrade requires a separately reviewed data-retention plan.")
