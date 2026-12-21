"""Independent, conservative research audit of the stateless stock recipe.

Does not overwrite serving models. Market inputs are historical champion OOS
scores, NOT an OOS replay of the deployed market ONNX; reports say so explicitly.
Selection never reads forward returns. Daily marks expose intra-cycle drawdown.
"""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import subprocess
import numpy as np
import pandas as pd
from refresh_vnindex_ultra import ROOT, TEAM, SUPER, load_module, save_json

REVISION='8ec5d31f5a990d4ad7c2dadedcc7d656261fe291'


def select(day, market):
    """Only contemporaneous features and model scores may affect eligibility."""
    p=np.asarray([market['score_bear'],market['score_sideway'],market['score_bull']],dtype=float)
    q=np.asarray([market['t60_bear'],market['t60_sideway'],market['t60_bull']],dtype=float)
    a,b=int(p.argmax()),int(q.argmax())
    margin=np.sort(p)[-1]-np.sort(p)[-2]
    certainty=1+float((p*np.log(np.clip(p,1e-12,1))).sum())/np.log(3)
    conviction=.55*margin+.30*certainty+.15*(a==b)
    conflict={a,b}=={0,2}
    if a==0 or p[0]>=.42 or conflict or (margin<.12 and conviction<.22):return []
    first=day.iloc[0]
    if first.ctx_stocks_above_ma20<.25 and first.ctx_cs_mcclellan_osc<0:return []
    if a==1 and (first.ctx_stocks_above_ma20<.5 or first.ctx_cs_mcclellan_osc<0):return []
    candidates=day[(day.median_dvol20>=5e9)&(day.up_score>=(.52 if a==2 else .57))]
    picks=candidates.sort_values(['rank_score','ticker'],ascending=[False,True]).head(5).ticker.tolist()
    return picks if len(picks)>=3 else []


def stateless_scores(direction,alpha_class,rank_lgb,rank_ridge,market):
    """Same clipping, mixture and absence of EMA as the original serving graph."""
    alpha=np.clip(.50*(rank_lgb+.5)+.30*alpha_class+.20*(rank_ridge+.5),.01,.99)
    prior=market[:,2]+.52*market[:,1]+.08*market[:,0]
    up=np.clip(.42*direction+.40*prior+.18*alpha,.01,.99)
    return up,alpha,.65*alpha+.35*up


def walk_forward(panel,features,output):
    from lightgbm import LGBMClassifier,LGBMRegressor
    from sklearn.metrics import roc_auc_score,accuracy_score
    predictions=[];folds=[]
    for year in range(2022,2027):
        boundary=pd.Timestamp(year=year,month=1,day=1)
        path=output/f'fold_{year}.parquet'
        train=panel[(panel.Date<boundary)&(panel.label_end_date<boundary)&panel.target_up20.notna()&(panel.Date>='2015-01-01')].copy()
        evaluation=panel[panel.Date.dt.year.eq(year)].copy()
        if evaluation.empty:continue
        assert train.label_end_date.max()<boundary
        folds.append(dict(year=year,rows=len(train),last_label_end=str(train.label_end_date.max().date())))
        if path.exists():predictions.append(pd.read_parquet(path));continue
        train['target_rank']=train.groupby('Date').fwd_ret20.rank(pct=True)-.5
        x=np.nan_to_num(train[features].to_numpy(np.float32),nan=0,posinf=0,neginf=0)
        z=np.nan_to_num(evaluation[features].to_numpy(np.float32),nan=0,posinf=0,neginf=0)
        counts=train.groupby('Date').Date.transform('size').to_numpy()
        weights=(1/counts)*np.exp(-np.log(2)*(boundary-train.Date).dt.days.to_numpy()/(365.25*4.5))
        params=dict(n_estimators=180,learning_rate=.025,num_leaves=23,max_depth=5,subsample=.8,colsample_bytree=.75,reg_lambda=30,random_state=42,n_jobs=1,verbosity=-1)
        direction=LGBMClassifier(**params,min_child_samples=200,class_weight='balanced').fit(x,train.target_up20.astype(int),sample_weight=weights).predict_proba(z)[:,1]
        alpha_class=LGBMClassifier(**params,min_child_samples=220,class_weight='balanced').fit(x,train.target_alpha20.astype(int),sample_weight=weights).predict_proba(z)[:,1]
        rank_lgb=LGBMRegressor(**params,min_child_samples=220).fit(x,train.target_rank,sample_weight=weights).predict(z)
        xm=x.mean(axis=0);xs=np.maximum(x.std(axis=0),1e-4);xn=(x-xm)/xs
        y=train.target_rank.to_numpy(np.float32);ym=y.mean()
        ridge=np.linalg.solve(xn.T@xn+3000*np.eye(x.shape[1]),xn.T@(y-ym))
        rank_ridge=((z-xm)/xs)@ridge+ym
        evaluation['dir_score']=direction;evaluation['alpha_class']=alpha_class;evaluation['rank_lgb']=rank_lgb;evaluation['rank_ridge']=rank_ridge
        # Keep unknown future outcomes. They must never determine the tradable universe.
        keep=['Date','ticker','target_up20','exec_ret20_oo','median_dvol20','ctx_stocks_above_ma20','ctx_cs_mcclellan_osc','dir_score','alpha_class','rank_lgb','rank_ridge']
        evaluation[keep].to_parquet(path,index=False);predictions.append(evaluation[keep])
        print(f'Purged stock fold {year}: train {len(train)}, observations {len(evaluation)}',flush=True)
    return pd.concat(predictions,ignore_index=True),folds


def backtest(oos,market,prices,calendar):
    nav=1.;daily=[];trades=[];issues=[]
    # Costs are assumptions, explicit and separate. No claim of broker-specific execution.
    buy_fee=.001;sell_fee=.001;sell_tax=.001;slippage=.00075
    available=sorted(set(oos.Date)&set(market.index))
    for day in available[::20]:
        index=calendar.get_loc(day)
        if index+21>=len(calendar):break
        group=oos[oos.Date.eq(day)]
        chosen=select(group,market.loc[day])
        entry,exit=calendar[index+1],calendar[index+21]
        base=nav;position_values=[];paths=[];executed=[]
        for ticker in chosen:
            raw=prices[ticker].reindex(calendar[index+1:index+22])
            opening=raw.iloc[0].Open
            if not np.isfinite(opening) or opening<=0 or raw.iloc[0].Volume<=0:
                issues.append(dict(date=str(day.date()),ticker=ticker,kind='ENTRY_NOT_EXECUTABLE_REMAIN_CASH'))
                paths.append(np.ones(21));continue
            executed.append(ticker)
            closes=raw.Close.where(raw.Close.gt(0)).ffill().fillna(opening).to_numpy()
            marked=closes/(opening*(1+slippage))*(1-buy_fee)
            closing=raw.iloc[-1].Open
            if not np.isfinite(closing) or closing<=0 or raw.iloc[-1].Volume<=0:
                issues.append(dict(date=str(day.date()),ticker=ticker,kind='EXIT_UNEXECUTABLE_ZERO_RECOVERY_STRESS'))
                marked[-1]=0
            else:marked[-1]=closing/(opening*(1+slippage))*(1-buy_fee)*(1-slippage)*(1-sell_fee-sell_tax)
            if raw.Close.pct_change(fill_method=None).abs().gt(.20).any():issues.append(dict(date=str(day.date()),ticker=ticker,kind='UNADJUSTED_CORPORATE_ACTION_PATH'))
            if raw.Close.isna().any():issues.append(dict(date=str(day.date()),ticker=ticker,kind='MISSING_DAILY_MARK_LAST_OBSERVED'))
            paths.append(marked)
        curve=np.mean(paths,axis=0) if paths else np.ones(21)
        nav=base*float(curve[-1])
        for stamp,value in zip(calendar[index+1:index+22],curve):daily.append(dict(Date=stamp,nav=base*float(value)))
        trades.append(dict(Date=str(day.date()),selected=chosen,executed=executed,net_return=nav/base-1,nav=nav))
    marks=pd.DataFrame(daily).drop_duplicates('Date',keep='last').sort_values('Date')
    if marks.empty:raise ValueError('No auditable daily marks')
    curve=marks.nav.to_numpy();maximum=np.maximum.accumulate(np.r_[1.,curve])[1:]
    invested=[t for t in trades if t['executed']]
    metrics=dict(total_return_pct=(nav-1)*100,max_drawdown_daily_pct=float((curve/maximum-1).min()*100),
                 invested_cycles=len(invested),cycles=len(trades),winning_cycles=sum(t['net_return']>0 for t in invested),
                 win_rate_pct=100*sum(t['net_return']>0 for t in invested)/len(invested) if invested else None)
    years=max((marks.Date.iloc[-1]-marks.Date.iloc[0]).days/365.25,1/365.25)
    returns=marks.nav.pct_change().dropna()
    metrics['cagr_pct']=(nav**(1/years)-1)*100
    metrics['sharpe_daily']=float(returns.mean()/returns.std(ddof=1)*np.sqrt(252)) if returns.std(ddof=1)>0 else 0.
    return metrics,marks,trades,issues


def run(cache,market20,market60,output):
    output.mkdir(parents=True,exist_ok=True)
    contract=json.loads((ROOT/'backend/src/main/resources/models/stock-coupled/contract.json').read_text())
    builder=load_module('audited_stock_panel',ROOT/'ml/upstream/stock_coupled/build_individual_stock_alpha_panel.py')
    builder.TEAM_DATA=cache/'current'/TEAM;builder.SUPER_DIR=cache/'current'/SUPER;builder.OUT_DIR=output/'panel';builder.main()
    panel=pd.read_parquet(builder.OUT_DIR/'stock_alpha_panel.parquet')
    # Undo the original builder's full-sample context-median fill. Serving graph
    # handles NaN as zero; use that same transformation inside each purged fold.
    super_frame=pd.read_parquet(builder.SUPER_DIR/'super_dataset.parquet')
    for name in [n for n in contract['features'] if n.startswith('ctx_')]:
        panel[name]=panel.Date.map(super_frame[name[4:]])
    oos,folds=walk_forward(panel,contract['features'],output)
    a=pd.read_csv(market20,parse_dates=['Date']);b=pd.read_csv(market60,parse_dates=['Date'])
    b=b[['Date','score_bear','score_sideway','score_bull']].rename(columns={c:'t60_'+c.split('_',1)[1] for c in ['score_bear','score_sideway','score_bull']})
    # No unsafe full-trained live T60 backfill into historical OOS dates.
    market=a.merge(b,on='Date',how='inner').set_index('Date')
    oos=oos.merge(market[['score_bear','score_sideway','score_bull']],left_on='Date',right_index=True,how='inner')
    up,alpha,rank=stateless_scores(*(oos[c].to_numpy() for c in ['dir_score','alpha_class','rank_lgb','rank_ridge']),oos[['score_bear','score_sideway','score_bull']].to_numpy())
    oos['up_score']=up;oos['alpha_score']=alpha;oos['rank_score']=rank
    paths=builder.TEAM_DATA/'prices'
    prices={p.stem:pd.read_csv(p,parse_dates=['Date']).set_index('Date') for p in paths.glob('*.csv')}
    calendar=prices['VNINDEX'].index.sort_values()
    metrics,marks,trades,issues=backtest(oos,market,prices,calendar)
    marks.to_csv(output/'daily_nav.csv',index=False)
    save_json(output/'report.json',dict(status='RESEARCH_PROXY_NOT_VALIDATED_LIVE_STRATEGY',source_commit=REVISION,
        generated_at=datetime.now(timezone.utc).isoformat(),stock_recipe='original_export_stateless_no_ema',
        market_recipe='historical_champion_OOS_not_deployed_market_ONNX',folds=folds,metrics=metrics,
        verified_live_metrics=None,issues=issues,trades=trades,
        limitations=['Cash settlement and order-book fill constraints are not simulated; 20-session holding is not a full settlement engine.',
         'Missing exits receive a zero-recovery stress assumption; missing daily marks carry last observation, not an executable quote.',
         'Corporate-action paths are flagged; price returns omit dividend cash flows.',
         'Market thresholds were proposed after viewing historical reports; a new untouched forward period is required.'],
        costs=dict(buy_fee=.001,sell_fee=.001,sell_tax=.001,slippage_each_side=.00075)))
    print(json.dumps(dict(metrics=metrics,issues=len(issues),status='RESEARCH_PROXY_NOT_VALIDATED_LIVE_STRATEGY')),flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--cache',type=Path,required=True);p.add_argument('--market20',type=Path,required=True);p.add_argument('--market60',type=Path,required=True);p.add_argument('--output',type=Path,required=True);a=p.parse_args();run(a.cache,a.market20,a.market60,a.output)
