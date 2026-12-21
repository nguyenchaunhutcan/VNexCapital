package com.equifolio.topdown;

import com.equifolio.optimizer.NativeRegimeForecast;
import com.equifolio.optimizer.NativeRegimeService;
import java.util.*;
import org.springframework.stereotype.Service;

/** Read-only policy over existing market predictions; never changes their ledger or weights. */
@Service
public class MarketConvictionService {
 public static final String VERSION="topdown-selective-v1";
 private final NativeRegimeService forecasts;
 public MarketConvictionService(NativeRegimeService forecasts){this.forecasts=forecasts;}
 public record Signal(boolean available,String status,String session,String action,String tier,
   Double margin,Double certainty,Double conviction,boolean aligned,List<String> reasons,
   NativeRegimeForecast t20,NativeRegimeForecast t60,String policyVersion){}
 public Signal current(){return evaluate(forecasts.predict(20),forecasts.predict(60));}
 public static Signal evaluate(NativeRegimeForecast a,NativeRegimeForecast b){
  if(a==null||b==null||!a.available()||!b.available())return unavailable("MARKET_DATA_UNAVAILABLE",a,b);
  if(!Objects.equals(a.session(),b.session()))return unavailable("MARKET_SESSION_MISMATCH",a,b);
  if(!valid(a.classScores())||!valid(b.classScores()))return unavailable("INVALID_MARKET_SCORES",a,b);
  double[] p=a.classScores().stream().mapToDouble(Double::doubleValue).toArray();
  double[] sorted=p.clone();Arrays.sort(sorted);double margin=sorted[2]-sorted[1];
  double entropy=0;for(double v:p)if(v>0)entropy-=v*Math.log(v)/Math.log(3);
  double certainty=Math.max(0,Math.min(1,1-entropy));
  boolean aligned=a.signal()==b.signal(), conflict=a.signal()*b.signal()==-1;
  double conviction=.55*margin+.30*certainty+.15*(aligned?1:0);
  String tier=conflict?"OBSERVE":aligned&&conviction>=.34?"ULTRA":conviction>=.28?"HIGH":conviction>=.22?"MODERATE":margin>=.12?"ACTIONABLE":"OBSERVE";
  String action;List<String> reasons;
  if(a.signal()==-1||p[0]>=.42){action="PROTECT";reasons=List.of("BEARISH_MARKET");}
  else if(conflict){action="OBSERVE";reasons=List.of("HORIZON_CONFLICT");}
  else if("OBSERVE".equals(tier)){action="OBSERVE";reasons=List.of("LOW_CONVICTION");}
  else{action="SELECTIVE";reasons=List.of(a.signal()==1?"BULLISH_SELECTIVE":"SIDEWAYS_REQUIRE_BREADTH");}
  return new Signal(true,"READY",a.session(),action,tier,margin,certainty,conviction,aligned,reasons,a,b,VERSION);
 }
 private static boolean valid(List<Double> p){
  return p!=null&&p.size()==3&&p.stream().allMatch(v->v!=null&&Double.isFinite(v)&&v>=0&&v<=1)
   &&Math.abs(p.stream().mapToDouble(Double::doubleValue).sum()-1)<1e-6;
 }
 private static Signal unavailable(String status,NativeRegimeForecast a,NativeRegimeForecast b){
  return new Signal(false,status,null,"UNAVAILABLE","UNAVAILABLE",null,null,null,false,List.of(status),a,b,VERSION);
 }
}
