ALTER TABLE attachments
    ALTER COLUMN content DROP NOT NULL,
    ADD COLUMN object_key text UNIQUE,
    ADD COLUMN deleting boolean NOT NULL DEFAULT false,
    ADD CONSTRAINT attachments_storage_check CHECK (
        (content IS NULL) <> (object_key IS NULL)
        AND (NOT deleting OR object_key IS NOT NULL)
    );
