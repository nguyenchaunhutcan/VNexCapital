package com.equifolio.optimizer;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.nio.file.Files;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Service;

/** Reads immutable completed-session rows produced by the original feature pipeline. */
@Service
@ConditionalOnProperty(name = "ml.ultra-enabled", havingValue = "true")
public class UltraFeatureStore {
  public record Input(LocalDate session, LocalDate previousSession, double[] features, double dailySigma) {
    double sigma(int horizon) { return dailySigma * Math.sqrt(horizon); }
  }
  private final UltraOnnxModel model;
  private final ResourceLoader resources;
  private final ObjectMapper mapper;
  private final String directory;

  public UltraFeatureStore(UltraOnnxModel model, ResourceLoader resources, ObjectMapper mapper,
      @Value("${ml.ultra-feature-directory:}") String directory) {
    this.model = model;
    this.resources = resources;
    this.mapper = mapper;
    this.directory = directory.isBlank() || directory.endsWith("/") ? directory : directory + "/";
  }

  public List<LocalDate> sessions(LocalDate from, LocalDate through) {
    if (directory.isBlank()) return List.of();
    try {
      var folder = resources.getResource(directory).getFile().toPath();
      if (!Files.isDirectory(folder)) return List.of();
      try (var entries = Files.list(folder)) {
        return entries.map(path -> path.getFileName().toString())
            .filter(name -> name.matches("\\d{4}-\\d{2}-\\d{2}\\.json"))
            .map(name -> LocalDate.parse(name.substring(0, 10)))
            .filter(day -> !day.isBefore(from) && !day.isAfter(through)).sorted().toList();
      }
    } catch (Exception error) { throw new IllegalArgumentException("ULTRA_FEATURES_INVALID", error); }
  }

  public Input read(LocalDate expected) {
    if (directory.isBlank()) throw new IllegalArgumentException("ULTRA_FEATURES_MISSING");
    var resource = resources.getResource(directory + expected + ".json");
    if (!resource.exists()) throw new IllegalArgumentException("ULTRA_FEATURES_MISSING");
    try (var in = resource.getInputStream()) {
      var row = mapper.readTree(in);
      if (!"equifolio.vnindex-ultra-features/v1".equals(row.path("schema").asText())
          || !"VNINDEX".equals(row.path("asset").asText())
          || !model.featureSchema().equals(row.path("feature_schema_sha256").asText()))
        throw new IllegalArgumentException("ULTRA_FEATURE_SCHEMA_MISMATCH");
      var session = LocalDate.parse(row.path("session").asText());
      var previous = LocalDate.parse(row.path("previous_market_session").asText());
      if (!session.equals(expected) || !previous.isBefore(session))
        throw new IllegalArgumentException("STALE_OR_INCOMPLETE_SESSION");
      var fields = row.path("features");
      var actual = new HashSet<String>();
      fields.fieldNames().forEachRemaining(actual::add);
      if (!fields.isObject() || !actual.equals(new HashSet<>(model.names())))
        throw new IllegalArgumentException("ULTRA_FEATURE_SCHEMA_MISMATCH");
      double[] features = new double[model.names().size()];
      int present = 0;
      for (int i = 0; i < features.length; i++) {
        var value = fields.get(model.names().get(i));
        if (value.isNull()) features[i] = Double.NaN;
        else {
          if (!value.isNumber() || !Double.isFinite(value.doubleValue()))
            throw new IllegalArgumentException("INVALID_MODEL_INPUT");
          features[i] = value.doubleValue();
          present++;
        }
      }
      var sigma = row.path("daily_sigma");
      if (present == 0 || !sigma.isNumber() || !Double.isFinite(sigma.doubleValue()) || sigma.doubleValue() <= 0)
        throw new IllegalArgumentException("INVALID_MODEL_INPUT");
      return new Input(session, previous, features, sigma.doubleValue());
    } catch (IllegalArgumentException error) { throw error; }
    catch (Exception error) { throw new IllegalArgumentException("ULTRA_FEATURES_INVALID", error); }
  }
}
