package com.equifolio.topdown;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class TopDownRankingServiceTest {
 @Test void forecastsRemainVisibleWhenLiquidityOrConvictionBlocksSelection(){
  var model=mock(CoupledStockModel.class);var store=mock(CoupledFeatureStore.class);var market=mock(MarketConvictionService.class);
  when(model.cutoff()).thenReturn("2026-10-28");when(model.index("ctx_stocks_above_ma20")).thenReturn(0);when(model.index("ctx_cs_mcclellan_osc")).thenReturn(1);
  when(market.current()).thenReturn(MarketConvictionService.evaluate(MarketConvictionServiceTest.forecast(.05,.1,.85),MarketConvictionServiceTest.forecast(.1,.15,.75)));
  var rows=new ArrayList<CoupledFeatureStore.Stock>();var scores=new ArrayList<CoupledStockModel.Scores>();
  for(int i=0;i<30;i++){float[] f=new float[61];f[0]=.6f;f[1]=.1f;rows.add(new CoupledFeatureStore.Stock("T"+i,f,100_000_000));scores.add(new CoupledStockModel.Scores(.7,.6,.8-i*.001));}
  when(store.read(LocalDate.parse("2026-11-12"))).thenReturn(new CoupledFeatureStore.Batch(LocalDate.parse("2026-11-12"),rows,List.of(),"first",119));
  when(model.predict(any(),any())).thenReturn(scores);
  var service=new TopDownRankingService(model,store,market);var observation=service.current();
  assertTrue(observation.available());assertEquals(30,observation.rows().size());assertEquals("OBSERVE",observation.action());assertTrue(observation.selectedTickers().isEmpty());
  for(int i=0;i<30;i++){var old=rows.get(i);rows.set(i,new CoupledFeatureStore.Stock(old.ticker(),old.features(),6_000_000_000d));}
  when(store.read(any())).thenReturn(new CoupledFeatureStore.Batch(LocalDate.parse("2026-11-12"),rows,List.of(),"second",119));
  var selected=service.current();assertEquals("SELECTIVE",selected.action());assertEquals(5,selected.selectedTickers().size());
  assertEquals(selected,service.current());verify(model,times(2)).predict(any(),any());
 }
 @Test void missingStockBatchDoesNotEraseTheAvailableMarketSignal(){
  var model=mock(CoupledStockModel.class);var store=mock(CoupledFeatureStore.class);var market=mock(MarketConvictionService.class);
  when(model.cutoff()).thenReturn("2026-10-28");when(market.current()).thenReturn(MarketConvictionService.evaluate(MarketConvictionServiceTest.forecast(.1,.2,.7),MarketConvictionServiceTest.forecast(.1,.2,.7)));
  when(store.read(any())).thenThrow(new IllegalArgumentException("STOCK_FEATURES_PENDING"));
  var result=new TopDownRankingService(model,store,market).current();assertFalse(result.available());assertTrue(result.market().available());assertEquals("STOCK_FEATURES_PENDING",result.status());verify(model,never()).predict(any(),any());
 }
}
