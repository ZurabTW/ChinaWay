ALTER TABLE manager_transfers
    ADD COLUMN from_amount numeric GENERATED ALWAYS AS ((data->>'fromAmount')::numeric) STORED,
    ADD COLUMN to_amount numeric GENERATED ALWAYS AS ((data->>'toAmount')::numeric) STORED;
ALTER TABLE company_exchanges
    ADD COLUMN from_amount numeric GENERATED ALWAYS AS ((data->>'fromAmount')::numeric) STORED,
    ADD COLUMN to_amount numeric GENERATED ALWAYS AS ((data->>'toAmount')::numeric) STORED;
ALTER TABLE rates
    ADD COLUMN rub_per_cny numeric GENERATED ALWAYS AS ((data->>'rubPerCny')::numeric) STORED,
    ADD COLUMN cny_per_usdt numeric GENERATED ALWAYS AS ((data->>'cnyPerUsdt')::numeric) STORED,
    ADD COLUMN cny_per_usd numeric GENERATED ALWAYS AS ((data->>'cnyPerUsd')::numeric) STORED,
    ADD COLUMN bonus_pct numeric GENERATED ALWAYS AS ((data->>'bonusPct')::numeric) STORED;
ALTER TABLE bonuses
    ADD COLUMN percent numeric GENERATED ALWAYS AS ((data->>'percent')::numeric) STORED;
