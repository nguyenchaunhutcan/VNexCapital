import unittest
import numpy as np
import pandas as pd
from audit_stock_coupled import select,stateless_scores,backtest


class StockCoupledAuditTest(unittest.TestCase):
    def data(self):
        day=pd.Timestamp('2025-01-02')
        rows=pd.DataFrame(dict(Date=[day]*4,ticker=['AAA','BBB','CCC','DDD'],median_dvol20=[6e9]*4,
             ctx_stocks_above_ma20=[.7]*4,ctx_cs_mcclellan_osc=[.1]*4,up_score=[.8]*4,
             rank_score=[.9,.8,.7,.6],exec_ret20_oo=[np.nan,.1,.2,.3]))
        market=pd.Series(dict(score_bear=.05,score_sideway=.1,score_bull=.85,t60_bear=.1,t60_sideway=.15,t60_bull=.75))
        return rows,market

    def test_selection_is_independent_of_future_returns(self):
        day,market=self.data();first=select(day,market)
        self.assertEqual(['AAA','BBB','CCC','DDD'],first)
        day['exec_ret20_oo']=[-1,100,np.nan,np.nan]
        self.assertEqual(first,select(day,market))

    def test_stateless_mix_matches_the_exported_graph_recipe(self):
        up,alpha,rank=stateless_scores(np.array([.6]),np.array([.7]),np.array([.1]),np.array([.2]),np.array([[.1,.2,.7]]))
        expected_alpha=.5*.6+.3*.7+.2*.7
        expected_up=.42*.6+.4*(.7+.52*.2+.08*.1)+.18*expected_alpha
        self.assertAlmostEqual(alpha[0],expected_alpha);self.assertAlmostEqual(up[0],expected_up)
        self.assertAlmostEqual(rank[0],.65*expected_alpha+.35*expected_up)

    def test_daily_drawdown_exposes_a_mid_cycle_fall(self):
        rows,market=self.data();calendar=pd.bdate_range(rows.Date.iloc[0],periods=23)
        prices={}
        for ticker in rows.ticker:
            raw=pd.DataFrame(dict(Open=100.,Close=100.,Volume=10000.),index=calendar)
            raw.loc[calendar[5:10],'Close']=50;prices[ticker]=raw
        metrics,_,trades,issues=backtest(rows,pd.DataFrame([market],index=[rows.Date.iloc[0]]),prices,calendar)
        self.assertLess(metrics['max_drawdown_daily_pct'],-49)
        self.assertGreater(metrics['total_return_pct'],-1)
        self.assertIn('AAA',trades[0]['selected'])

    def test_missing_exit_is_flagged_and_stressed_not_removed_before_selection(self):
        rows,market=self.data();calendar=pd.bdate_range(rows.Date.iloc[0],periods=23)
        prices={t:pd.DataFrame(dict(Open=100.,Close=100.,Volume=10000.),index=calendar) for t in rows.ticker}
        prices['AAA'].loc[calendar[21],'Open']=np.nan
        metrics,_,trades,issues=backtest(rows,pd.DataFrame([market],index=[rows.Date.iloc[0]]),prices,calendar)
        self.assertIn('AAA',trades[0]['selected']);self.assertLess(metrics['total_return_pct'],-24)
        self.assertTrue(any(i['kind']=='EXIT_UNEXECUTABLE_ZERO_RECOVERY_STRESS' for i in issues))


if __name__=='__main__':unittest.main()
