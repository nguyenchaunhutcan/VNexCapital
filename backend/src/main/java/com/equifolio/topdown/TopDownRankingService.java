package com.equifolio.topdown;

import java.time.LocalDate;
import java.util.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Service;

/** Stateless observations only: no dependency on portfolios, preferences or order execution. */
@Service
@ConditionalOnProperty(name="ml.stock-coupled-enabled",havingValue="true")
public class TopDownRankingService {
 public record Row(int rank,String ticker,double upScore,double alphaScore,double rankScore,double medianTradedValue,boolean liquid,boolean selected){}
 public record Ranking(boolean available,String status,String session,int horizonSessions,String modelId,String modelCutoff,
   int universeCount,int eligibleCount,List<String> excludedTickers,String action,List<String> reasons,
   MarketConvictionService.Signal market,List<Row> rows,List<String> selectedTickers,String evaluationStatus,String modelSha256){}
 private final CoupledStockModel model;private final CoupledFeatureStore features;private final MarketConvictionService market;
 private String cacheKey;private Ranking cached;
 public TopDownRankingService(CoupledStockModel model,CoupledFeatureStore features,MarketConvictionService market){this.model=model;this.features=features;this.market=market;}
 public synchronized Ranking current(){
  var signal=market.current();
  if(!signal.available())return unavailable(signal.status(),signal);
  try{
   LocalDate day=LocalDate.parse(signal.session());
   if(day.isAfter(LocalDate.parse(model.cutoff()).plusDays(90)))return unavailable("REFIT_REQUIRED",signal);
   var batch=features.read(day);
   String key=batch.digest()+":"+signal.t20().bundleSha256()+":"+signal.t60().bundleSha256()+":"+signal.t20().classScores()+":"+signal.t60().classScores();
   if(key.equals(cacheKey)&&cached!=null)return cached;
   float[][] x=batch.stocks().stream().map(CoupledFeatureStore.Stock::features).toArray(float[][]::new);
   var scores=model.predict(x,signal.t20().classScores());
   var order=new ArrayList<Integer>();for(int i=0;i<x.length;i++)order.add(i);
   order.sort(Comparator.<Integer>comparingDouble(i->scores.get(i).rank()).reversed().thenComparing(i->batch.stocks().get(i).ticker()));
   double breadth=x[0][model.index("ctx_stocks_above_ma20")],mcc=x[0][model.index("ctx_cs_mcclellan_osc")];
   String action=signal.action();var reasons=new ArrayList<>(signal.reasons());
   if(breadth<.25&&mcc<0){action="PROTECT";reasons.add("WEAK_MARKET_BREADTH");}
   if("SELECTIVE".equals(action)&&signal.t20().signal()==0&&(breadth<.5||mcc<0)){action="OBSERVE";reasons.add("SIDEWAYS_BREADTH_NOT_CONFIRMED");}
   double minimum=signal.t20().signal()==1?.52:.57;
   var selected=new ArrayList<String>();
   if("SELECTIVE".equals(action))for(int i:order){var row=batch.stocks().get(i);if(row.liquidity()>=5_000_000_000d&&scores.get(i).up()>=minimum&&selected.size()<5)selected.add(row.ticker());}
   if("SELECTIVE".equals(action)&&selected.size()<3){selected.clear();action="OBSERVE";reasons.add("INSUFFICIENT_QUALIFIED_STOCKS");}
   var rows=new ArrayList<Row>();int rank=0;
   for(int i:order){var stock=batch.stocks().get(i);var score=scores.get(i);rows.add(new Row(++rank,stock.ticker(),score.up(),score.alpha(),score.rank(),stock.liquidity(),stock.liquidity()>=5_000_000_000d,selected.contains(stock.ticker())));}
   cached=new Ranking(true,"READY",day.toString(),20,model.id(),model.cutoff(),119,rows.size(),batch.excluded(),action,List.copyOf(reasons),signal,List.copyOf(rows),List.copyOf(selected),"PROSPECTIVE_VALIDATION_REQUIRED",model.digest());
   cacheKey=key;return cached;
  }catch(IllegalArgumentException ex){return unavailable(ex.getMessage()!=null&&ex.getMessage().matches("[A-Z_]{1,64}")?ex.getMessage():"STOCK_FEATURES_INVALID",signal);}
 }
 private Ranking unavailable(String status,MarketConvictionService.Signal signal){
  return new Ranking(false,status,signal.session(),20,model.id(),model.cutoff(),119,0,List.of(),"UNAVAILABLE",List.of(status),signal,List.of(),List.of(),"PROSPECTIVE_VALIDATION_REQUIRED",model.digest());
 }
}
