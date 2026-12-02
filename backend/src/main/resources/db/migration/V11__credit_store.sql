CREATE TABLE lorebook.credit_packages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(40) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    credits INT NOT NULL CHECK (credits BETWEEN 1 AND 1000),
    price_cents INT NOT NULL CHECK (price_cents > 0),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    featured BOOLEAN NOT NULL DEFAULT FALSE
);

INSERT INTO lorebook.credit_packages (code, name, credits, price_cents, featured)
VALUES ('credits-50', '50 créditos', 50, 490, FALSE),
       ('credits-150', '150 créditos', 150, 1290, TRUE),
       ('credits-400', '400 créditos', 400, 2990, FALSE);

CREATE TABLE lorebook.credit_orders (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL REFERENCES lorebook.accounts(user_id),
    package_id UUID NOT NULL REFERENCES lorebook.credit_packages(id),
    credits INT NOT NULL CHECK (credits BETWEEN 1 AND 1000),
    price_cents INT NOT NULL CHECK (price_cents > 0),
    status TEXT NOT NULL CHECK (status IN ('PENDING', 'PAID', 'DECLINED', 'EXPIRED')),
    payment_method TEXT NOT NULL,
    simulate_decline BOOLEAN NOT NULL DEFAULT FALSE,
    provider_reference TEXT UNIQUE,
    created_at TIMESTAMPTZ NOT NULL,
    paid_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ NOT NULL,
    CHECK ((status = 'PAID') = (paid_at IS NOT NULL)),
    CHECK (expires_at > created_at)
);
CREATE INDEX credit_orders_paid_by_user_idx ON lorebook.credit_orders (user_id, paid_at) WHERE status = 'PAID';
CREATE INDEX credit_orders_pending_idx ON lorebook.credit_orders (expires_at, created_at) WHERE status = 'PENDING';

ALTER TABLE lorebook.ai_credit_grants
    ALTER COLUMN granted_by DROP NOT NULL,
    ADD COLUMN source TEXT NOT NULL DEFAULT 'ADMIN' CHECK (source IN ('ADMIN', 'WELCOME', 'PURCHASE')),
    ADD COLUMN order_id UUID REFERENCES lorebook.credit_orders(id),
    ADD CONSTRAINT ai_credit_grants_source_details CHECK (
        (source = 'ADMIN' AND granted_by IS NOT NULL AND order_id IS NULL)
        OR (source = 'WELCOME' AND granted_by IS NULL AND order_id IS NULL)
        OR (source = 'PURCHASE' AND granted_by IS NULL AND order_id IS NOT NULL)
    );
CREATE UNIQUE INDEX ai_credit_grants_one_welcome ON lorebook.ai_credit_grants (user_id) WHERE source = 'WELCOME';
CREATE UNIQUE INDEX ai_credit_grants_one_purchase ON lorebook.ai_credit_grants (order_id) WHERE order_id IS NOT NULL;

INSERT INTO lorebook.ai_credit_grants (id, user_id, credits, reason, source)
SELECT gen_random_uuid(), user_id, 20, 'Bônus de boas-vindas', 'WELCOME' FROM lorebook.accounts
ON CONFLICT (user_id) WHERE source = 'WELCOME' DO NOTHING;

REVOKE ALL ON TABLE lorebook.credit_packages, lorebook.credit_orders FROM PUBLIC;
