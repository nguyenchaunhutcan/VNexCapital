#!/usr/bin/env python3
"""Create one isolated fixed-allocation demo from 2020 using observed ETF/SJC quotes.

No existing user, market quote, or history is changed. Savings rate is an explicit
5.5% assumption; ETF distributions are excluded. Run without --apply to preview.
"""
import argparse
from datetime import date, datetime
from decimal import Decimal
import hashlib
import json
from pathlib import Path
from zoneinfo import ZoneInfo
import bcrypt
from seed_demo_data import Portfolio, Quotes, add_months, psql, rounded, sql, PASSWORD, ROOT

D = Decimal
NAME = 'demo_balanced_extended'  # Already recognized by the backend's DemoData allowlist.
WEIGHTS = tuple(map(D, ('.35', '.35', '.20', '.10')))


class BalancedPortfolio(Portfolio):
    def trade(self, day, ticker, quantity):
        if not quantity:
            return
        qty = D(quantity)
        price = self.quotes.at('GOLD_ASK' if qty > 0 else 'GOLD_SJC', day) if ticker == 'GOLD_SJC' else self.quotes.at(ticker, day)
        gross = rounded(abs(qty) * price)
        fee = rounded(gross * D('.001')) if ticker != 'GOLD_SJC' else D(0)
        tax = fee if qty < 0 else D(0)
        cash = -gross - fee if qty > 0 else gross - fee - tax
        if cash < 0 and -cash > self.balances.get('VND_WALLET', 0):
            raise ValueError('Insufficient simulated cash')
        self.post(day, 'TRADE_BUY' if qty > 0 else 'TRADE_SELL',
                  f'{ticker}: {abs(qty)} @ {price}; phí {fee}, thuế {tax}',
                  [('ASSET_' + ticker, qty), ('VND_WALLET', cash), ('TRADING_COSTS', fee + tax)])

    def values(self, day):
        stock = self.balances.get('ASSET_E1VFVN30', D(0)) * self.quotes.at('E1VFVN30', day)
        gold = self.balances.get('ASSET_GOLD_SJC', D(0)) * self.quotes.at('GOLD_SJC', day)
        savings = sum((v for k, v in self.balances.items() if k.startswith('SAVINGS_')), D(0))
        cash = self.balances.get('VND_WALLET', D(0))
        return stock + gold + savings + cash, stock, gold, savings, cash

    def allocate(self, day):
        nav, _, _, savings, _ = self.values(day)
        desired = {'E1VFVN30': int(nav * WEIGHTS[0] / self.quotes.at('E1VFVN30', day) / 100) * 100,
                   'GOLD_SJC': int(nav * WEIGHTS[1] / self.quotes.at('GOLD_ASK', day))}
        for side in (-1, 1):
            for ticker, target in desired.items():
                delta = target - int(self.balances.get('ASSET_' + ticker, 0))
                if delta * side > 0:
                    self.trade(day, ticker, delta)
        principal = rounded(max(D(0), nav * WEIGHTS[2] - savings))
        if principal > 0:
            account = f'SAVINGS_BALANCED_{len(self.deposits) + 1:03d}'
            self.post(day, 'SAVINGS_DEPOSIT', 'Tiết kiệm mô phỏng 3 tháng, lãi suất giả định 5.5%/năm',
                      [(account, principal), ('VND_WALLET', -principal)])
            self.deposits.append(dict(account=account, bank='Vietcombank (mô phỏng)', principal=principal,
                                      rate=D('5.5'), term=3, start=day, maturity=add_months(day, 3), settled=True))


def build(data):
    rows = [r for r in data['rows'] if r['date'] >= '2020-01-01']
    if not rows or rows[0]['date'] > '2020-01-10':
        raise ValueError('Missing early-2020 history')
    fields = {'E1VFVN30': 'stock', 'GOLD_SJC': 'goldBuy', 'GOLD_ASK': 'goldSell', 'VNINDEX': 'index'}
    values = {ticker: {date.fromisoformat(r['date']): D(str(r[field])) for r in rows} for ticker, field in fields.items()}
    for r in rows:
        if any(D(str(r[f])) <= 0 for f in fields.values()) or r['goldBuy'] > r['goldSell']:
            raise ValueError('Invalid quote')
        if not 0 <= (date.fromisoformat(r['date']) - date.fromisoformat(r['goldDate'])).days <= 7:
            raise ValueError('Future or stale gold quote')
    p = BalancedPortfolio(NAME, Quotes(values), D(0))
    p.inject(date.fromisoformat(rows[0]['date']), 2_000_000_000)
    quarter = None
    for r in rows:
        day = date.fromisoformat(r['date'])
        active_before = {d['account'] for d in p.deposits if p.balances.get(d['account'], 0) > 0}
        p.settle_due(day)
        matured = any(p.balances.get(account, 0) == 0 for account in active_before)
        current = (day.year, (day.month - 1) // 3)
        if current != quarter or matured:
            p.allocate(day)
        p.snapshots.append((day, *map(rounded, p.values(day)), p.quotes.at('VNINDEX', day)))
        quarter = current
    return p


def export_sql(p, password_hash, today):
    out = ['BEGIN;', "SELECT pg_advisory_xact_lock(hashtext('equifolio_demo_seed_v1'));", "SET LOCAL lock_timeout='10s';",
           'DO $seed$ DECLARE uid BIGINT; txid BIGINT; BEGIN',
           f"IF EXISTS(SELECT 1 FROM users WHERE username={sql(NAME)}) THEN RAISE EXCEPTION 'Demo already exists; refusing to alter it'; END IF;",
           'INSERT INTO users(username,email,password_hash,risk_score,risk_aversion_lambda,risk_profile,created_at) VALUES('
           + ','.join(map(sql, [NAME, NAME + '@demo.equifolio.test', password_hash, 50, 5, 'BALANCED', p.snapshots[0][0]])) + ') RETURNING id INTO uid;']
    for asset, weight in zip(['STOCK', 'GOLD', 'SAVINGS', 'CASH'], WEIGHTS):
        out.append(f'INSERT INTO portfolio_targets(user_id,asset_class,target_weight) VALUES(uid,{sql(asset)},{weight});')
    for account, balance in p.balances.items():
        ticker = account[6:] if account.startswith('ASSET_') else 'VND'
        out.append(f'INSERT INTO accounts(user_id,account_code,asset_type,balance,created_at) VALUES(uid,{sql(account)},{sql(ticker)},{balance},{sql(p.snapshots[0][0])});')
    for day, kind, description, entries, serial in p.transactions:
        stamp = f'{day} 09:{serial // 60:02d}:{serial % 60:02d}+07'
        out.append('INSERT INTO transactions(transaction_code,user_id,type,status,description,created_at) VALUES('
                   + ','.join([sql(f'DEMO_BALANCED_2020_{serial:05d}'), 'uid', sql(kind), "'POSTED'", sql('[DEMO] ' + description), sql(stamp)]) + ') RETURNING id INTO txid;')
        for account, amount in entries:
            monetary = amount
            if account.startswith('ASSET_'):
                ticker = account[6:]
                quote = 'GOLD_ASK' if ticker == 'GOLD_SJC' and amount > 0 else ticker
                monetary = rounded(amount * p.quotes.at(quote, day))
            out.append(f'INSERT INTO entries(transaction_id,account_id,amount,monetary_value,created_at) SELECT txid,id,{amount},{monetary},{sql(stamp)} FROM accounts WHERE user_id=uid AND account_code={sql(account)};')
    for row in p.snapshots:
        out.append('INSERT INTO portfolio_snapshots(user_id,snapshot_date,total_nav,stock_value,gold_value,savings_value,cash_value,vnindex_value,snapshot_source) VALUES(uid,' + ','.join(map(sql, [*row, 'DEMO'])) + ');')
    for dep in p.deposits:
        settled = p.balances[dep['account']] == 0
        accrued = rounded(dep['principal'] * dep['rate'] / 100 * D((min(today, dep['maturity']) - dep['start']).days) / 365)
        vals = [dep['bank'], dep['principal'], dep['rate'], 3, dep['start'], dep['maturity'], False, accrued, 'SETTLED' if settled else 'ACTIVE', dep['start']]
        out.append('INSERT INTO savings_deposits(user_id,account_id,bank_name,principal_amount,interest_rate,term_months,start_date,maturity_date,auto_rollover,accrued_interest,status,created_at) SELECT uid,id,' + ','.join(map(sql, vals)) + f' FROM accounts WHERE user_id=uid AND account_code={sql(dep["account"])};')
    out += ["INSERT INTO allocation_preferences(user_id,mode,horizon_sessions) VALUES(uid,'SAA',20);",
            "INSERT INTO equity_investment_preferences(user_id,mode,etf_weight) VALUES(uid,'ETF',1);", 'END $seed$;', 'COMMIT;']
    return '\n'.join(out)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--data', type=Path, default=ROOT / 'frontend/public/data/investment-comparison-v1.json')
    parser.add_argument('--output', type=Path)
    parser.add_argument('--container', default='equifolio-postgres')
    parser.add_argument('--database', default='equifolio')
    args = parser.parse_args()
    p = build(json.loads(args.data.read_text()))
    today = datetime.now(ZoneInfo('Asia/Ho_Chi_Minh')).date()
    script = export_sql(p, bcrypt.hashpw(PASSWORD.encode(), bcrypt.gensalt(rounds=10)).decode(), today)
    if args.output:
        args.output.write_text(script)
        args.output.chmod(0o600)
    if args.apply:
        psql(args.container, args.database, script=script)
    nav, stock, gold, savings, cash = p.snapshots[-1][1:6]
    print(json.dumps(dict(username=NAME, applied=args.apply, start=str(p.snapshots[0][0]), end=str(p.snapshots[-1][0]),
                         snapshots=len(p.snapshots), transactions=len(p.transactions), initial_capital=2_000_000_000,
                         final_nav=str(nav), weights={k:float(v/nav) for k,v in zip(['STOCK','GOLD','SAVINGS','CASH'],[stock,gold,savings,cash])},
                         data_sha256=hashlib.sha256(args.data.read_bytes()).hexdigest(),
                         assumptions='Quarterly SAA; 5.5% savings; ETF distributions excluded; simulated holdings.'), indent=2))


if __name__ == '__main__':
    main()
