-- Keep exchange observations separate from cash assets and the DNSE training candles.
CREATE TABLE market_equity_catalogue (
 ticker VARCHAR(32) PRIMARY KEY,
 company_name TEXT NOT NULL,
 exchange VARCHAR(8) NOT NULL CHECK(exchange IN ('HOSE','HNX','UPCOM')),
 security_type VARCHAR(8) NOT NULL CHECK(security_type IN ('STOCK','ETF')),
 active BOOLEAN NOT NULL DEFAULT true,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE market_equity_quotes (
 ticker VARCHAR(32) NOT NULL REFERENCES market_equity_catalogue(ticker),
 trade_date DATE NOT NULL,
 price NUMERIC(19,4) NOT NULL CHECK(price>0),
 reference_price NUMERIC(19,4) CHECK(reference_price>0),
 open_price NUMERIC(19,4) NOT NULL CHECK(open_price>0),
 high_price NUMERIC(19,4) NOT NULL CHECK(high_price>0),
 low_price NUMERIC(19,4) NOT NULL CHECK(low_price>0),
 volume NUMERIC(24,4) NOT NULL CHECK(volume>=0),
 observed_at TIMESTAMPTZ NOT NULL,
 fetched_at TIMESTAMPTZ NOT NULL,
 is_final BOOLEAN NOT NULL,
 provider VARCHAR(20) NOT NULL CHECK(provider='VNDIRECT'),
 PRIMARY KEY(ticker,trade_date),
 CHECK(high_price>=greatest(open_price,low_price,price)),
 CHECK(low_price<=least(open_price,high_price,price))
);
