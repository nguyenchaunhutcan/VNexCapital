package com.equifolio.market;
import com.equifolio.common.ApiResponse;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;
@RestController
@RequestMapping("/api/v1/market")
public class MarketUniverseController {
 private final JdbcTemplate jdbc;private final MarketService market;
 public MarketUniverseController(JdbcTemplate jdbc,MarketService market){this.jdbc=jdbc;this.market=market;}
 @GetMapping("/universe")
 public ApiResponse<List<Map<String,Object>>> universe(@RequestParam(defaultValue="VN100") String group){
  if(!List.of("VN100","VN30").contains(group))throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.BAD_REQUEST,"Rổ chỉ số không hợp lệ.");
  return ApiResponse.success(jdbc.queryForList("""
   SELECT u.universe,u.as_of,u.ticker,u.company_name AS name,u.source_url,u.verification,
    coalesce((SELECT max(p.trade_date) FROM market_prices p JOIN assets a ON a.ticker=p.ticker WHERE p.ticker=u.ticker AND a.asset_class='STOCK'),
             (SELECT max(o.trade_date) FROM market_stock_observations o WHERE o.ticker=u.ticker)) AS latest_date
   FROM market_universe_members u
   WHERE u.universe=? AND u.as_of=(SELECT max(as_of) FROM market_universe_members WHERE universe=?)
   ORDER BY u.ticker
   """,group,group));
 }
 public record StockQuote(String ticker,String name,String assetClass,BigDecimal price,LocalDate tradeDate,Instant updatedAt,Double changeRatio,Double changeValue,boolean simulationAvailable){}
 @GetMapping("/stock-prices")
 public ApiResponse<List<StockQuote>> stocks(){
  var rows=new ArrayList<StockQuote>();
  for(var p:market.getLatestMarketPriceDtos())if("STOCK".equals(p.assetClass()))rows.add(new StockQuote(p.ticker(),p.name(),p.assetClass(),p.price(),p.tradeDate(),p.updatedAt(),p.changeRatio(),p.changeValue(),true));
  rows.addAll(jdbc.query("""
   SELECT u.ticker,u.company_name,q.trade_date,q.price,q.updated_at,
    (SELECT p.price FROM market_stock_observations p WHERE p.ticker=u.ticker AND p.trade_date<q.trade_date ORDER BY p.trade_date DESC LIMIT 1) AS previous_price
   FROM market_universe_members u
   JOIN LATERAL (SELECT o.* FROM market_stock_observations o WHERE o.ticker=u.ticker ORDER BY o.trade_date DESC LIMIT 1) q ON true
   LEFT JOIN assets a ON a.ticker=u.ticker
   WHERE u.universe='VN100' AND u.as_of=(SELECT max(as_of) FROM market_universe_members WHERE universe='VN100')
    AND (a.asset_class IS NULL OR a.asset_class<>'STOCK')
   """,(rs,n)->{
    var price=rs.getBigDecimal(4);var previous=rs.getBigDecimal(6);double diff=previous==null?0:price.subtract(previous).doubleValue();double change=previous==null||previous.signum()<=0?0:Math.round(diff/previous.doubleValue()*10000.0)/100.0;
    return new StockQuote(rs.getString(1),rs.getString(2),"STOCK",price,rs.getDate(3).toLocalDate(),rs.getTimestamp(5).toInstant(),change,diff,false);
   }));
  // Prefer timestamped all-exchange observations; retain older verified fallbacks.
  var merged=new java.util.TreeMap<String,StockQuote>();
  for(var row:rows)merged.put(row.ticker(),row);
  var exchangeQuotes=jdbc.query("""
   SELECT c.ticker,c.company_name,q.price,q.trade_date,q.observed_at,q.reference_price,
    coalesce(a.asset_class='STOCK',false) AS simulation_available
   FROM market_equity_catalogue c
   JOIN LATERAL (SELECT p.* FROM market_equity_quotes p WHERE p.ticker=c.ticker ORDER BY p.trade_date DESC LIMIT 1) q ON true
   LEFT JOIN assets a ON a.ticker=c.ticker WHERE c.active
   ORDER BY c.ticker
   """,(rs,n)->{
    var price=rs.getBigDecimal(3);var previous=rs.getBigDecimal(6);
    double diff=previous==null?0:price.subtract(previous).doubleValue();
    double change=previous==null||previous.signum()<=0?0:Math.round(diff/previous.doubleValue()*10000.0)/100.0;
    return new StockQuote(rs.getString(1),rs.getString(2),"STOCK",price,rs.getDate(4).toLocalDate(),rs.getTimestamp(5).toInstant(),change,diff,rs.getBoolean(7));
   });
  for(var row:exchangeQuotes){
   var old=merged.get(row.ticker());
   if(old==null||old.tradeDate()==null||!row.tradeDate().isBefore(old.tradeDate()))merged.put(row.ticker(),row);
  }
  return ApiResponse.success(new ArrayList<>(merged.values()));
 }
}
