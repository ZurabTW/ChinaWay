CREATE TABLE accounts (
    id text PRIMARY KEY,
    email text UNIQUE NOT NULL,
    name text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('owner', 'ru', 'cn')),
    active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
    sid varchar PRIMARY KEY,
    sess json NOT NULL,
    expire timestamp(6) NOT NULL
);
CREATE INDEX sessions_expire_idx ON sessions (expire);

CREATE TABLE attachments (
    id text PRIMARY KEY,
    app text NOT NULL CHECK (app IN ('uchet', 'poisk')),
    uploader text NOT NULL,
    mime text NOT NULL,
    content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 20971520)
);

DO $$
DECLARE
    table_name text;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'orders', 'entries', 'manager_transfers', 'company_expenses', 'company_exchanges',
        'rates', 'bonuses', 'search_requests', 'search_options', 'search_events'
    ] LOOP
        EXECUTE format('CREATE TABLE %I (
            scope text NOT NULL,
            id text NOT NULL,
            data jsonb NOT NULL CHECK (jsonb_typeof(data) = ''object''),
            PRIMARY KEY (scope, id)
        )', table_name);
    END LOOP;
END $$;

ALTER TABLE entries
    ADD COLUMN amount numeric GENERATED ALWAYS AS ((data->>'amount')::numeric) STORED,
    ADD COLUMN rate numeric GENERATED ALWAYS AS ((data->>'rate')::numeric) STORED,
    ADD COLUMN cny numeric GENERATED ALWAYS AS ((data->>'cny')::numeric) STORED;
ALTER TABLE company_expenses
    ADD COLUMN amount numeric GENERATED ALWAYS AS ((data->>'amount')::numeric) STORED,
    ADD COLUMN cny numeric GENERATED ALWAYS AS ((data->>'cny')::numeric) STORED;
CREATE INDEX entries_order_idx ON entries (scope, (data->>'orderId'));
CREATE INDEX entries_receipt_idx ON entries ((data->>'receipt'));
CREATE INDEX requests_author_idx ON search_requests ((data->>'createdBy'));
CREATE INDEX events_request_idx ON search_events ((data->>'reqId'));
CREATE INDEX options_photo_idx ON search_options ((data->>'photo'));
