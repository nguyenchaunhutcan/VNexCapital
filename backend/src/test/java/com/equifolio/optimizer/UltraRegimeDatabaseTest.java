package com.equifolio.optimizer;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.core.io.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.*;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.transaction.support.TransactionTemplate;

@EnabledIfEnvironmentVariable(named = "EQUIFOLIO_ULTRA_TEST_URL", matches = "jdbc:postgresql:.*")
class UltraRegimeDatabaseTest {
  @Test void concurrentIdempotencyCarryGapRevisionsAndRestartUseSeparateHorizonStreams() throws Exception {
    String url = System.getenv("EQUIFOLIO_ULTRA_TEST_URL");
    var adminSource = new DriverManagerDataSource(url, "postgres", "ultra-test");
    var admin = new JdbcTemplate(adminSource);
    String schema = "ultra_test_" + UUID.randomUUID().toString().replace("-", "");
    admin.execute("CREATE SCHEMA " + schema);
    var mapper = new ObjectMapper();
    try (var model = new UltraOnnxModel(new DefaultResourceLoader(), mapper, "classpath:models/vnindex-ultra/")) {
      var source = new DriverManagerDataSource(url + (url.contains("?") ? "&" : "?") + "currentSchema=" + schema, "postgres", "ultra-test");
      new ResourceDatabasePopulator(new ClassPathResource("db/migration/V8__regime_prediction_ledger.sql")).execute(source);
      var jdbc = new JdbcTemplate(source);
      var tx = new TransactionTemplate(new DataSourceTransactionManager(source));
      var features = mock(UltraFeatureStore.class);
      var reference = mapper.readTree(getClass().getResourceAsStream("/models/ultra_reference.json"));
      double[] x = UltraOnnxModelTest.vector(reference.get("rows").get(2).get("features"));
      double daily = reference.get("rows").get(2).path("daily_sigma").asDouble();
      var predecessors = Map.of(LocalDate.parse("2026-10-29"), LocalDate.parse("2026-10-28"),
          LocalDate.parse("2026-10-30"), LocalDate.parse("2026-10-29"),
          LocalDate.parse("2026-11-03"), LocalDate.parse("2026-11-02"));
      when(features.read(any())).thenAnswer(call -> {
        LocalDate day = call.getArgument(0);
        return new UltraFeatureStore.Input(day, predecessors.getOrDefault(day, day.minusDays(1)), x.clone(), daily);
      });
      var service = new UltraRegimeService(model, features, jdbc, tx, mapper);
      var firstDay = LocalDate.parse("2026-10-29");
      try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
        for (int horizon : new int[] {20, 60, 120}) {
          var tasks = new ArrayList<Future<NativeRegimeForecast>>();
          for (int i = 0; i < 5; i++) tasks.add(pool.submit(() -> service.predict(horizon, at(firstDay))));
          var first = tasks.getFirst().get(30, TimeUnit.SECONDS);
          assertTrue(first.available(), first.status()); assertTrue(first.emaReset());
          for (var task : tasks) assertEquals(first, task.get(30, TimeUnit.SECONDS));
          assertEquals(first, new UltraRegimeService(model, features, jdbc, tx, mapper).predict(horizon, at(firstDay)));
        }
      }
      assertEquals(3, jdbc.queryForObject("SELECT count(*) FROM ml_regime_predictions", Integer.class));
      var state = mapper.readTree(jdbc.queryForObject("SELECT state::text FROM ml_regime_streams WHERE stream_key=?", String.class, model.streamKey(60)));
      var previous = mapper.convertValue(state.get("ema"), double[].class);
      var expected = model.predict(x, daily * Math.sqrt(60), 60, previous, true);
      tx.setReadOnly(true);
      var next = tx.execute(status -> {
        status.setRollbackOnly();
        return service.predict(60, at(LocalDate.parse("2026-10-30")));
      });
      assertTrue(next.available(), next.status()); assertFalse(next.emaReset());
      assertArrayEquals(expected.scores(), next.classScores().stream().mapToDouble(Double::doubleValue).toArray(), 1e-9);
      var gap = service.predict(60, at(LocalDate.parse("2026-11-03")));
      assertTrue(gap.available(), gap.status()); assertTrue(gap.emaReset());
      x[0] += .01;
      assertEquals("PREDICTION_CONFLICT", service.predict(60, at(LocalDate.parse("2026-11-03"))).status());
      assertEquals("OUT_OF_ORDER_SESSION", service.predict(60, at(LocalDate.parse("2026-11-02"))).status());
      assertEquals("REFIT_REQUIRED", service.predict(60, at(LocalDate.parse("2027-03-01"))).status());
      assertEquals(5, jdbc.queryForObject("SELECT count(*) FROM ml_regime_predictions", Integer.class));
    } finally { admin.execute("DROP SCHEMA " + schema + " CASCADE"); }
  }
  private static ZonedDateTime at(LocalDate date) { return date.atTime(17, 0).atZone(RegimeMarketData.ZONE); }

  @Test void firstCurrentRequestReplaysAllAvailableSessionsBeforePublishing() throws Exception {
    String url = System.getenv("EQUIFOLIO_ULTRA_TEST_URL");
    var admin = new JdbcTemplate(new DriverManagerDataSource(url, "postgres", "ultra-test"));
    String schema = "ultra_replay_" + UUID.randomUUID().toString().replace("-", "");
    admin.execute("CREATE SCHEMA " + schema);
    var mapper = new ObjectMapper();
    try (var model = new UltraOnnxModel(new DefaultResourceLoader(), mapper, "classpath:models/vnindex-ultra/")) {
      var source = new DriverManagerDataSource(url + (url.contains("?") ? "&" : "?") + "currentSchema=" + schema, "postgres", "ultra-test");
      new ResourceDatabasePopulator(new ClassPathResource("db/migration/V8__regime_prediction_ledger.sql")).execute(source);
      var jdbc = new JdbcTemplate(source);
      var tx = new TransactionTemplate(new DataSourceTransactionManager(source));
      var features = mock(UltraFeatureStore.class);
      var reference = mapper.readTree(getClass().getResourceAsStream("/models/ultra_reference.json"));
      double[] x = UltraOnnxModelTest.vector(reference.get("rows").get(2).get("features"));
      double daily = reference.get("rows").get(2).path("daily_sigma").asDouble();
      var days = List.of(LocalDate.parse("2026-10-28"), LocalDate.parse("2026-10-29"),
          LocalDate.parse("2026-10-30"), LocalDate.parse("2026-11-02"));
      when(features.sessions(any(), any())).thenReturn(days);
      for (int i = 0; i < days.size(); i++) {
        LocalDate previous = i == 0 ? LocalDate.parse("2026-10-27") : days.get(i - 1);
        when(features.read(days.get(i))).thenReturn(new UltraFeatureStore.Input(days.get(i), previous, x.clone(), daily));
      }
      double[] previous = {1.0/3, 1.0/3, 1.0/3};
      double[] expected = null;
      for (int i = 0; i < days.size(); i++) {
        var result = model.predict(x, daily * Math.sqrt(60), 60, previous, i > 0);
        expected = result.scores(); previous = result.ema();
      }
      var service = new UltraRegimeService(model, features, jdbc, tx, mapper);
      var result = service.predict(60, at(days.getLast()));
      assertTrue(result.available(), result.status()); assertFalse(result.emaReset());
      assertArrayEquals(expected, result.classScores().stream().mapToDouble(Double::doubleValue).toArray(), 1e-9);
      assertEquals(4, jdbc.queryForObject("SELECT count(*) FROM ml_regime_predictions", Integer.class));
      assertEquals(result, service.predict(60, at(days.getLast())));
      assertEquals(4, jdbc.queryForObject("SELECT count(*) FROM ml_regime_predictions", Integer.class));
    } finally { admin.execute("DROP SCHEMA " + schema + " CASCADE"); }
  }
}
