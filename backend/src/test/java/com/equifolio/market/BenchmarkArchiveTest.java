package com.equifolio.market;
import java.util.*;
import java.math.BigDecimal;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
class BenchmarkArchiveTest {
 private Map<String,Object> bar(String day,Number close){return Map.of("date",day,"close",close);}
 @Test void rollingSyncPreserves2020AndAcceptsCorrections() {
  var old=List.of(bar("2020-01-02",966.67),bar("2026-10-29",1755.61));
  var recent=List.of(bar("2026-10-29",1755.60),bar("2026-10-30",1741.62));
  var merged=BenchmarkStore.mergeHistory(old,recent);
  assertEquals(3,merged.size());assertEquals("2020-01-02",merged.getFirst().get("date"));
  assertEquals(new BigDecimal("1755.6"),merged.get(1).get("close"));
  assertEquals(merged,BenchmarkStore.mergeHistory(merged,recent));
 }
 @Test void numericRepresentationsNormalizeForStablePublication() {
  var a=BenchmarkStore.mergeHistory(List.of(),List.of(bar("2026-10-30",new BigDecimal("1741.6200"))));
  assertEquals(a,BenchmarkStore.mergeHistory(a,List.of(bar("2026-10-30",1741.62))));
  assertEquals(a,BenchmarkStore.mergeHistory(a,List.of()));
 }
}
