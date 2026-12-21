package com.equifolio.topdown;
import com.equifolio.optimizer.NativeRegimeForecast;
import java.util.List;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class MarketConvictionServiceTest {
 static NativeRegimeForecast forecast(double a,double b,double c){return new NativeRegimeForecast(true,"READY","2026-11-12","test",List.of(a,b,c),c-a,false,"digest");}
 @Test void lowConvictionIsAnAvailableObservationNotAMissingForecast(){
  var s=MarketConvictionService.evaluate(forecast(.30,.36,.34),forecast(.30,.36,.34));
  assertTrue(s.available());assertEquals("READY",s.status());assertEquals("OBSERVE",s.action());assertEquals("OBSERVE",s.tier());
 }
 @Test void clearBullAllowsSelectionButBearOnlyProtects(){
  var bull=MarketConvictionService.evaluate(forecast(.05,.10,.85),forecast(.10,.15,.75));
  assertEquals("SELECTIVE",bull.action());assertEquals("ULTRA",bull.tier());assertTrue(bull.aligned());
  var bear=MarketConvictionService.evaluate(forecast(.8,.15,.05),forecast(.7,.2,.1));assertEquals("PROTECT",bear.action());
 }
 @Test void opposingHorizonsCannotCreateAHighConvictionEntry(){
  var s=MarketConvictionService.evaluate(forecast(.05,.1,.85),forecast(.8,.15,.05));assertTrue(s.available());assertEquals("OBSERVE",s.action());assertTrue(s.reasons().contains("HORIZON_CONFLICT"));
 }
 @Test void missingAndDifferentDatesRemainDistinctFromObserve(){
  var s=MarketConvictionService.evaluate(forecast(.1,.2,.7),NativeRegimeForecast.unavailable("ULTRA_FEATURES_MISSING"));assertFalse(s.available());assertEquals("UNAVAILABLE",s.action());
  var b=new NativeRegimeForecast(true,"READY","2026-11-11","test",List.of(.1,.2,.7),.6,false,"digest");
  assertEquals("MARKET_SESSION_MISMATCH",MarketConvictionService.evaluate(forecast(.1,.2,.7),b).status());
 }
 @Test void invalidScoresNeverProduceAMarketAction(){
  assertEquals("INVALID_MARKET_SCORES",MarketConvictionService.evaluate(forecast(.5,.5,.5),forecast(.1,.2,.7)).status());
 }
}
