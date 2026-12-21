package com.equifolio.optimizer;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import java.nio.file.*;
import java.time.LocalDate;
import java.util.*;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.core.io.DefaultResourceLoader;
import org.springframework.test.util.ReflectionTestUtils;

class UltraOnnxModelTest {
  static final ObjectMapper MAPPER = new ObjectMapper();
  static UltraOnnxModel model;
  static JsonNode reference;
  @TempDir Path temporary;

  @BeforeAll static void load() throws Exception {
    model = new UltraOnnxModel(new DefaultResourceLoader(), MAPPER, "classpath:models/vnindex-ultra/");
    try (var in = UltraOnnxModelTest.class.getResourceAsStream("/models/ultra_reference.json")) {
      reference = MAPPER.readTree(in);
    }
  }
  @AfterAll static void close() { if (model != null) model.close(); }

  static double[] vector(JsonNode values) {
    double[] result = new double[values.size()];
    for (int i = 0; i < result.length; i++) result[i] = values.get(i).isNull() ? Double.NaN : values.get(i).doubleValue();
    return result;
  }

  @Test void originalGraphsMatchPythonIncludingMissingValuesAndStateForAllHorizons() throws Exception {
    assertEquals(267, model.names().size());
    assertEquals(reference.path("feature_schema_sha256").asText(), model.featureSchema());
    assertEquals(3, Set.of(model.streamKey(20), model.streamKey(60), model.streamKey(120)).size());
    for (int horizon : new int[] {20, 60, 120}) {
      double[] previous = {1.0/3, 1.0/3, 1.0/3};
      for (int i = 0; i < reference.get("rows").size(); i++) {
        var row = reference.get("rows").get(i);
        var expected = reference.path("predictions").path(Integer.toString(horizon)).get(i);
        var actual = model.predict(vector(row.get("features")), row.path("daily_sigma").asDouble() * Math.sqrt(horizon),
            horizon, previous, i > 0);
        assertArrayEquals(vector(expected.get("class_scores")), actual.scores(), 1e-9);
        assertArrayEquals(vector(expected.get("ema")), actual.ema(), 1e-9);
        assertArrayEquals(vector(expected.get("raw_scores")), actual.raw(), 1e-9);
        previous = actual.ema();
      }
    }
  }

  @Test void coldStartIgnoresOldStateAndRejectsInvalidInput() throws Exception {
    var row = reference.get("rows").get(0);
    double[] x = vector(row.get("features"));
    double sigma = row.path("daily_sigma").asDouble() * Math.sqrt(60);
    var cold = model.predict(x, sigma, 60, new double[] {1, 0, 0}, false);
    assertArrayEquals(vector(reference.path("predictions").path("60").get(0).get("class_scores")), cold.scores(), 1e-9);
    double[] valid = {1.0/3, 1.0/3, 1.0/3};
    assertThrows(IllegalArgumentException.class, () -> model.predict(new double[16], sigma, 60, valid, false));
    double[] missing = new double[267]; Arrays.fill(missing, Double.NaN);
    assertThrows(IllegalArgumentException.class, () -> model.predict(missing, sigma, 60, valid, false));
    double[] infinite = x.clone(); infinite[0] = Double.POSITIVE_INFINITY;
    assertThrows(IllegalArgumentException.class, () -> model.predict(infinite, sigma, 60, valid, false));
    assertThrows(IllegalArgumentException.class, () -> model.predict(x, 0, 60, valid, false));
    assertThrows(IllegalArgumentException.class, () -> model.predict(x, sigma, 60, new double[] {.8, .8, .8}, true));
  }

  @Test void fileAdapterPreservesColumnOrderNullsAndHorizonSigmaAndRejectsBadSchema() throws Exception {
    var row = reference.get("rows").get(2);
    var payload = payload(row);
    Path file = temporary.resolve(row.path("session").asText() + ".json");
    MAPPER.writeValue(file.toFile(), payload);
    var store = new UltraFeatureStore(model, new DefaultResourceLoader(), MAPPER, temporary.toUri().toString());
    var date = LocalDate.parse(row.path("session").asText());
    var actual = store.read(date);
    assertArrayEquals(vector(row.get("features")), actual.features());
    assertEquals(Math.sqrt(6), actual.sigma(120) / actual.sigma(20), 1e-12);
    assertEquals("ULTRA_FEATURES_MISSING", assertThrows(IllegalArgumentException.class,
        () -> store.read(date.plusDays(1))).getMessage());
    ((ObjectNode) payload.get("features")).remove(model.names().getFirst());
    MAPPER.writeValue(file.toFile(), payload);
    assertEquals("ULTRA_FEATURE_SCHEMA_MISMATCH", assertThrows(IllegalArgumentException.class, () -> store.read(date)).getMessage());
    payload = payload(row); payload.put("session", "2026-10-27");
    MAPPER.writeValue(file.toFile(), payload);
    assertEquals("STALE_OR_INCOMPLETE_SESSION", assertThrows(IllegalArgumentException.class, () -> store.read(date)).getMessage());
    payload = payload(row); payload.put("daily_sigma", -1);
    MAPPER.writeValue(file.toFile(), payload);
    assertEquals("INVALID_MODEL_INPUT", assertThrows(IllegalArgumentException.class, () -> store.read(date)).getMessage());
  }

  static ObjectNode payload(JsonNode row) {
    var value = MAPPER.createObjectNode();
    value.put("schema", "equifolio.vnindex-ultra-features/v1"); value.put("asset", "VNINDEX");
    value.put("session", row.path("session").asText());
    value.put("previous_market_session", row.path("previous_market_session").asText());
    value.put("feature_schema_sha256", model.featureSchema());
    value.put("daily_sigma", row.path("daily_sigma").asDouble());
    var fields = value.putObject("features");
    for (int i = 0; i < model.names().size(); i++) fields.set(model.names().get(i), row.get("features").get(i));
    return value;
  }

  @Test void corruptedPackagedGraphIsRejectedBeforeUse() throws Exception {
    var loader = new DefaultResourceLoader();
    try (var in = loader.getResource("classpath:models/vnindex-ultra/checksums.json").getInputStream()) {
      var manifest = MAPPER.readTree(in);
      for (var names = manifest.fieldNames(); names.hasNext();) {
        String name = names.next();
        try (var source = loader.getResource("classpath:models/vnindex-ultra/" + name).getInputStream()) {
          Files.copy(source, temporary.resolve(name));
        }
      }
      MAPPER.writeValue(temporary.resolve("checksums.json").toFile(), manifest);
    }
    Files.write(temporary.resolve("t60.onnx"), new byte[] {0});
    assertThrows(IllegalStateException.class, () -> new UltraOnnxModel(loader, MAPPER, temporary.toUri().toString()));
  }

  @Test void existingForecastEntryPointRoutesAllHorizonsToUltraWhenEnabled() {
    var ultra = mock(UltraRegimeService.class);
    var legacy = mock(EmbeddedRegimeService.class);
    var service = new NativeRegimeService("http://127.0.0.1:1", "", MAPPER);
    ReflectionTestUtils.setField(service, "engine", "shock-onnx");
    ReflectionTestUtils.setField(service, "ultra", ultra);
    ReflectionTestUtils.setField(service, "embedded", legacy);
    for (int horizon : new int[] {20, 60, 120}) {
      var expected = NativeRegimeForecast.unavailable("ULTRA_FEATURES_MISSING");
      when(ultra.predict(horizon)).thenReturn(expected);
      assertEquals(expected, service.predict(horizon));
      verify(ultra).predict(horizon);
    }
    verifyNoInteractions(legacy);
    ReflectionTestUtils.setField(service, "ultra", null);
    when(legacy.predict(60)).thenReturn(NativeRegimeForecast.unavailable("LEGACY"));
    assertEquals("LEGACY", service.predict(60).status());
  }
}
