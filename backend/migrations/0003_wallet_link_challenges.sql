CREATE TABLE IF NOT EXISTS wallet_link_challenges (
                                                      nonce TEXT PRIMARY KEY,
                                                      address TEXT NOT NULL,
                                                      company_id INTEGER NOT NULL,
                                                      message TEXT NOT NULL,
                                                      expires_at INTEGER NOT NULL,
                                                      consumed_at TEXT,
                                                      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                                                      FOREIGN KEY (company_id) REFERENCES companies(id)
);

CREATE INDEX IF NOT EXISTS idx_wallet_link_challenges_expiry
    ON wallet_link_challenges(expires_at);
