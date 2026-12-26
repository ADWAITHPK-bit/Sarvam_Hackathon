"""Private voice cards, linked replies, topics and durable deletion receipts."""
from alembic import op

revision = "0003_cards_topics"
down_revision = "0002_api_grants"


def upgrade():
    op.execute('''CREATE TABLE voice_cards (
        id UUID PRIMARY KEY, owner_id UUID NOT NULL, message_id UUID NOT NULL REFERENCES voice_messages(id) ON DELETE CASCADE,
        message_revision INTEGER NOT NULL, sender_name VARCHAR(80) NOT NULL, token_hash VARCHAR(64) NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL, revoked_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL)''')
    op.execute('CREATE INDEX ix_voice_cards_owner_id ON voice_cards(owner_id)')
    op.execute('CREATE INDEX ix_voice_cards_message_id ON voice_cards(message_id)')
    op.execute('ALTER TABLE voice_messages ADD COLUMN reply_to_card_id UUID REFERENCES voice_cards(id) ON DELETE CASCADE')
    op.execute('ALTER TABLE voice_messages ADD COLUMN reply_to_message_id UUID REFERENCES voice_messages(id) ON DELETE CASCADE')
    op.execute('''CREATE FUNCTION check_reply_parent() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        IF NEW.payload->>'direction' = 'inbound' THEN
            IF NOT EXISTS (SELECT 1 FROM voice_cards c JOIN voice_messages m ON m.id=c.message_id
                WHERE c.id=NEW.reply_to_card_id AND m.id=NEW.reply_to_message_id
                AND c.owner_id=NEW.owner_id AND m.owner_id=NEW.owner_id AND m.family_member_id=NEW.family_member_id)
            THEN RAISE EXCEPTION 'Invalid reply relationship'; END IF;
        ELSIF NEW.reply_to_card_id IS NOT NULL OR NEW.reply_to_message_id IS NOT NULL THEN
            RAISE EXCEPTION 'Outbound messages cannot have reply parents';
        END IF; RETURN NEW; END $$''')
    op.execute('''CREATE TRIGGER linked_reply BEFORE INSERT OR UPDATE ON voice_messages
        FOR EACH ROW EXECUTE FUNCTION check_reply_parent()''')
    op.execute('ALTER TABLE processing_jobs DROP CONSTRAINT processing_jobs_message_id_fkey')
    op.execute('ALTER TABLE processing_jobs ALTER COLUMN message_id DROP NOT NULL')
    op.execute('ALTER TABLE processing_jobs ADD CONSTRAINT processing_jobs_message_id_fkey FOREIGN KEY(message_id) REFERENCES voice_messages(id) ON DELETE SET NULL')
    op.execute('''CREATE TABLE family_topics (
        id UUID PRIMARY KEY, owner_id UUID NOT NULL, family_member_id UUID NOT NULL REFERENCES family_members(id),
        source_message_id UUID NOT NULL REFERENCES voice_messages(id) ON DELETE CASCADE, source_revision INTEGER NOT NULL,
        date_expression_id UUID REFERENCES date_expressions(id) ON DELETE SET NULL,
        revision INTEGER NOT NULL, status VARCHAR(12) NOT NULL, payload JSONB NOT NULL, created_at TIMESTAMPTZ NOT NULL)''')
    for column in ['owner_id', 'family_member_id', 'source_message_id']:
        op.execute(f'CREATE INDEX ix_family_topics_{column} ON family_topics({column})')
    for table in ['voice_cards', 'family_topics']:
        op.execute(f'ALTER TABLE {table} ENABLE ROW LEVEL SECURITY')
        op.execute(f'REVOKE ALL ON {table} FROM anon, authenticated')
        op.execute(f'GRANT ALL ON {table} TO service_role')
    # Card hashes are server-only. Owners read topics through RLS or the API.
    op.execute('GRANT SELECT ON family_topics TO authenticated')
    op.execute('CREATE POLICY owner_read ON family_topics FOR SELECT TO authenticated USING (owner_id = auth.uid())')


def downgrade():
    raise RuntimeError('Destructive downgrade requires a reviewed retention plan.')
