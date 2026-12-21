import json
import unittest
from decimal import Decimal
from seed_balanced_2020 import build, export_sql, ROOT, NAME

class Balanced2020Test(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.p = build(json.loads((ROOT / 'frontend/public/data/investment-comparison-v1.json').read_text()))

    def test_transactions_balance_in_money_and_replay_exactly(self):
        balances = {}
        for day, kind, _, entries, _ in self.p.transactions:
            total = Decimal(0)
            for account, amount in entries:
                balances[account] = balances.get(account, Decimal(0)) + amount
                price = Decimal(1)
                if account.startswith('ASSET_'):
                    ticker = account[6:]
                    price = self.p.quotes.at('GOLD_ASK' if ticker == 'GOLD_SJC' and amount > 0 else ticker, day)
                total += amount * price
            self.assertLess(abs(total), Decimal('.001'))
            self.assertGreaterEqual(balances.get('VND_WALLET', 0), 0)
        self.assertEqual(balances, self.p.balances)
        self.assertEqual(sum(tx[1] == 'CAPITAL_INJECTION' for tx in self.p.transactions), 1)

    def test_history_and_holdings_are_consistent(self):
        self.assertEqual(str(self.p.snapshots[0][0]), '2020-01-02')
        self.assertGreater(len(self.p.snapshots), 1500)
        for day, nav, stock, gold, savings, cash, _ in self.p.snapshots:
            self.assertLess(abs(nav-stock-gold-savings-cash), Decimal('.001'))
            self.assertTrue(all(v >= 0 for v in [stock, gold, savings, cash]))
        self.assertEqual(self.p.balances['EQUITY_CAPITAL'], -2_000_000_000)
        self.assertTrue(self.p.balances['ASSET_E1VFVN30'] % 100 == 0)
        self.assertTrue(self.p.balances['ASSET_GOLD_SJC'] % 1 == 0)

    def test_export_is_isolated_and_refuses_existing_account(self):
        script = export_sql(self.p, 'test-hash', self.p.snapshots[-1][0])
        self.assertIn('Demo already exists; refusing to alter it', script)
        self.assertIn(NAME, script)
        self.assertNotIn('UPDATE ', script)
        self.assertNotIn('DELETE ', script)
        self.assertNotIn('INSERT INTO market_prices', script)
        self.assertIn("VALUES(uid,'SAA',20)", script)
        self.assertIn("VALUES(uid,'ETF',1)", script)
        self.assertTrue(script.endswith('COMMIT;'))

if __name__ == '__main__':
    unittest.main()
