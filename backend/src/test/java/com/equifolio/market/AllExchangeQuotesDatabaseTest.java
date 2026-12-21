package com.equifolio.market;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;

@EnabledIfEnvironmentVariable(named="EQUIFOLIO_ULTRA_TEST_URL",matches="jdbc:postgresql:.*")
class AllExchangeQuotesDatabaseTest {
 @Test void latestExchangeQuotesMergeWithoutDuplicatesAndPreserveCashAndNewerFallbacks(){
  String url=System.getenv("EQUIFOLIO_ULTRA_TEST_URL");
  var admin=new JdbcTemplate(new DriverManagerDataSource(url,"postgres","ultra-test"));
  String schema="quotes_"+UUID.randomUUID().toString().replace("-","");admin.execute("CREATE SCHEMA "+schema);
  try{
   var source=new DriverManagerDataSource(url+(url.contains("?")?"&":"?")+"currentSchema="+schema,"postgres","ultra-test");
   var jdbc=new JdbcTemplate(source);
   jdbc.execute("CREATE TABLE assets(ticker text PRIMARY KEY,asset_class text)");
   jdbc.execute("CREATE TABLE market_universe_members(ticker text,company_name text,universe text,as_of date)");
   jdbc.execute("CREATE TABLE market_stock_observations(ticker text,trade_date date,price numeric,updated_at timestamptz)");
   new ResourceDatabasePopulator(new ClassPathResource("db/migration/V23__all_exchange_quotes.sql")).execute(source);
   jdbc.update("INSERT INTO assets VALUES ('VND','CASH'),('FPT','STOCK')");
   for(String ticker:List.of("VND","FPT","ABC","OLD")){
    jdbc.update("INSERT INTO market_equity_catalogue VALUES (?,?, 'HOSE','STOCK',true,now())",ticker,ticker);
    jdbc.update("INSERT INTO market_equity_quotes VALUES (?, '2026-11-12',20500,20000,20000,21000,19000,12345,'2026-11-12T10:00:00+07','2026-11-12T10:15:00+07',false,'VNDIRECT')",ticker);
   }
   jdbc.update("UPDATE market_equity_catalogue SET active=false WHERE ticker='OLD'");
   jdbc.update("INSERT INTO market_equity_quotes SELECT ticker,'2026-11-11',19000,20000,20000,21000,19000,1000,'2026-11-11T15:00:00+07',now(),true,'VNDIRECT' FROM market_equity_catalogue WHERE ticker='ABC'");
   var market=mock(MarketService.class);
   when(market.getLatestMarketPriceDtos()).thenReturn(List.of(
    new MarketPriceDto("VND","Cash","CASH",BigDecimal.ONE,LocalDate.parse("2026-11-12"),Instant.EPOCH,0.0,0.0),
    new MarketPriceDto("FPT","FPT","STOCK",BigDecimal.valueOf(21000),LocalDate.parse("2026-11-11"),Instant.EPOCH,0.0,0.0)));
   var rows=new MarketUniverseController(jdbc,market).stocks().getData();
   assertEquals(List.of("ABC","FPT","VND"),rows.stream().map(MarketUniverseController.StockQuote::ticker).toList());
   var vnd=rows.get(2);assertEquals(20500,vnd.price().intValue());assertFalse(vnd.simulationAvailable());
   assertEquals(2.5,vnd.changeRatio());assertEquals(500.0,vnd.changeValue());
   assertEquals(Instant.parse("2026-11-12T03:00:00Z"),vnd.updatedAt());
   assertTrue(rows.get(1).simulationAvailable());assertEquals(LocalDate.parse("2026-11-12"),rows.getFirst().tradeDate());
   assertEquals("CASH",jdbc.queryForObject("SELECT asset_class FROM assets WHERE ticker='VND'",String.class));
   when(market.getLatestMarketPriceDtos()).thenReturn(List.of(new MarketPriceDto("FPT","FPT","STOCK",BigDecimal.valueOf(22000),LocalDate.parse("2026-11-13"),Instant.EPOCH,0.0,0.0)));
   assertEquals(22000,new MarketUniverseController(jdbc,market).stocks().getData().get(1).price().intValue());
  }finally{admin.execute("DROP SCHEMA "+schema+" CASCADE");}
 }
}
