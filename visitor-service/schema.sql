CREATE TABLE IF NOT EXISTS visitors (
    browser_hash TEXT PRIMARY KEY NOT NULL,
    first_seen INTEGER NOT NULL,
    last_seen INTEGER NOT NULL,
    entry_page TEXT NOT NULL,
    nickname TEXT NOT NULL DEFAULT '',
    note TEXT NOT NULL DEFAULT '',
    note_page TEXT NOT NULL DEFAULT '',
    note_at INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS visitors_recent ON visitors(last_seen DESC);
CREATE INDEX IF NOT EXISTS notes_recent ON visitors(note_at DESC) WHERE note <> '';
