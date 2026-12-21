package com.equifolio.market;

import static org.junit.jupiter.api.Assertions.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

/** Uses isolated schemas on a disposable PostgreSQL server, never the application database. */
@EnabledIfEnvironmentVariable(named="EQUIFOLIO_ULTRA_TEST_URL",matches="jdbc:postgresql:.*")
class StockHistoryDatabaseTest {
 private static class Fixture implements AutoCloseable {
  final String schema="candles_"+UUID.randomUUID().toString().replace("-","");
  final JdbcTemplate admin,jdbc;final LocalDate today=LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh"));
  Fixture(){
   String url=System.getenv("EQUIFOLIO_ULTRA_TEST_URL");
   admin=new JdbcTemplate(new DriverManagerDataSource(url,"postgres","ultra-test"));
   admin.execute("CREATE SCHEMA "+schema);
   jdbc=new JdbcTemplate(new DriverManagerDataSource(url+(url.contains("?")?"&":"?")+"currentSchema="+schema,"postgres","ultra-test"));
   jdbc.execute("CREATE TABLE assets(ticker text PRIMARY KEY,asset_class text)");
   jdbc.execute("CREATE TABLE market_prices(ticker text,trade_date date,price numeric,updated_at timestamptz)");
   jdbc.execute("CREATE TABLE market_stock_observations(ticker text,trade_date date,price numeric,updated_at timestamptz)");
   jdbc.execute("CREATE TABLE market_stock_daily_bars(ticker text,trade_date date,open_price numeric,high_price numeric,low_price numeric,close_price numeric,volume numeric,provider text,updated_at timestamptz)");
   jdbc.execute("CREATE TABLE market_equity_quotes(ticker text,trade_date date,open_price numeric,high_price numeric,low_price numeric,price numeric,volume numeric,provider text,observed_at timestamptz,is_final boolean)");
  }
  List<StockHistoryController.StockBar> history(String ticker){return new StockHistoryController(jdbc).history(ticker).getBody().getData();}
  public void close(){admin.execute("DROP SCHEMA "+schema+" CASCADE");}
 }
 @Test void currentCandleUsesActualExchangeOHLCAndCompletedHistoryKeepsDNSE(){
  try(var f=new Fixture()){
   f.jdbc.update("INSERT INTO assets VALUES ('SJS','STOCK')");
   f.jdbc.update("INSERT INTO market_stock_daily_bars VALUES ('SJS',?,54800,54800,53600,54300,21900,'DNSE',now()),('SJS',?,54000,54000,54000,54000,100,'DNSE',now())",f.today.minusDays(1),f.today);
   f.jdbc.update("INSERT INTO market_equity_quotes VALUES ('SJS',?,54500,54500,53000,53000,2200,'VNDIRECT',now(),false),('SJS',?,55000,56000,52000,54000,500,'VNDIRECT',now(),true)",f.today,f.today.minusDays(1));
   f.jdbc.update("INSERT INTO market_prices VALUES ('SJS',?,53000,now())",f.today);
   f.jdbc.update("INSERT INTO market_stock_observations VALUES ('SJS',?,53000,now())",f.today);
   var rows=f.history(" sjs ");assertEquals(2,rows.size());
   assertEquals("DNSE",rows.getFirst().source());assertEquals(54300,rows.getFirst().close().intValue());assertEquals(Boolean.TRUE,rows.getFirst().isFinal());
   var current=rows.getLast();assertEquals(f.today,current.date());assertEquals("VNDIRECT",current.source());
   assertEquals(54500,current.open().intValue());assertEquals(54500,current.high().intValue());assertEquals(53000,current.low().intValue());
   assertEquals(53000,current.close().intValue());assertEquals(2200,current.volume().intValue());assertEquals(Boolean.FALSE,current.isFinal());
  }
 }
 @Test void genuineCloseOnlyStaysMissingAndCashVNDDoesNotBecomeAnEquityCandle(){
  try(var f=new Fixture()){
   f.jdbc.update("INSERT INTO assets VALUES ('VND','CASH'),('CLOSE','STOCK')");
   f.jdbc.update("INSERT INTO market_prices VALUES ('VND',?,1,now()),('CLOSE',?,10000,now())",f.today,f.today);
   f.jdbc.update("INSERT INTO market_stock_observations VALUES ('CLOSE',?,9999,now())",f.today);
   assertTrue(f.history("VND").isEmpty());
   f.jdbc.update("INSERT INTO market_equity_quotes VALUES ('VND',?,14450,14650,14350,14500,3839300,'VNDIRECT',now(),false)",f.today);
   assertEquals(14500,f.history("VND").getFirst().close().intValue());
   var closeOnly=f.history("CLOSE");assertEquals(1,closeOnly.size());assertEquals(10000,closeOnly.getFirst().close().intValue());
   assertNull(closeOnly.getFirst().open());assertNull(closeOnly.getFirst().high());assertNull(closeOnly.getFirst().low());assertNull(closeOnly.getFirst().volume());assertNull(closeOnly.getFirst().isFinal());
   assertTrue(f.history("UNKNOWN").isEmpty());
  }
 }
 @Test void historyIsBoundedToEightHundredUniqueDatesAndFinalExchangeCandlesAreMarked(){
  try(var f=new Fixture()){
   f.jdbc.update("INSERT INTO market_stock_daily_bars SELECT 'FPT',?::date-n,100,110,90,105,1000,'DNSE',now() FROM generate_series(1,805) n",f.today);
   f.jdbc.update("INSERT INTO market_equity_quotes VALUES ('FPT',?,100,110,90,105,1000,'VNDIRECT',now(),true)",f.today);
   var rows=f.history("FPT");assertEquals(800,rows.size());assertEquals(800,rows.stream().map(StockHistoryController.StockBar::date).distinct().count());
   assertEquals(f.today.minusDays(799),rows.getFirst().date());assertEquals(f.today,rows.getLast().date());assertEquals(Boolean.TRUE,rows.getLast().isFinal());
   for(int i=1;i<rows.size();i++)assertTrue(rows.get(i).date().isAfter(rows.get(i-1).date()));
  }
 }
}
