package com.equifolio.optimizer;

import ai.onnxruntime.*;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Service;

/** Original 267-feature graphs; preprocessing, gates and EMA are inside ONNX. */
@Service
@ConditionalOnProperty(name = "ml.ultra-enabled", havingValue = "true")
public class UltraOnnxModel implements AutoCloseable {
  public record Prediction(double[] scores, double[] ema, double[] raw) {}
  private final OrtEnvironment environment = OrtEnvironment.getEnvironment();
  private final Map<Integer, OrtSession> sessions = new HashMap<>();
  private final Map<Integer, String> digests = new HashMap<>();
  private final Map<Integer, LocalDate> boundaries = new HashMap<>();
  private final List<String> names;
  private final String featureSchema;

  public UltraOnnxModel(ResourceLoader resources, ObjectMapper mapper,
      @Value("${ml.ultra-directory:classpath:models/vnindex-ultra/}") String directory) {
    String prefix = directory.endsWith("/") ? directory : directory + "/";
    try {
      JsonNode manifest;
      try (var in = resources.getResource(prefix + "checksums.json").getInputStream()) {
        manifest = mapper.readTree(in);
      }
      var payloads = new HashMap<String, byte[]>();
      for (var fields = manifest.fields(); fields.hasNext();) {
        var entry = fields.next();
        if (!entry.getKey().matches("[a-zA-Z0-9_.-]+")) throw new IllegalStateException("Invalid bundle path");
        try (var in = resources.getResource(prefix + entry.getKey()).getInputStream()) {
          byte[] bytes = in.readAllBytes();
          if (!ShockOnnxModel.hash(bytes).equals(entry.getValue().asText()))
            throw new IllegalStateException("Ultra model checksum mismatch: " + entry.getKey());
          payloads.put(entry.getKey(), bytes);
        }
      }
      List<String> columns = null;
      String schema = null;
      for (int horizon : new int[] {20, 60, 120}) {
        byte[] bytes = Objects.requireNonNull(payloads.get("t" + horizon + ".onnx"), "Missing model");
        byte[] metadata = Objects.requireNonNull(payloads.get("t" + horizon + ".json"), "Missing contract");
        var contract = mapper.readTree(metadata);
        var current = new ArrayList<String>();
        contract.path("features").forEach(v -> current.add(v.asText()));
        String currentSchema = ShockOnnxModel.hash((String.join("\n", current) + "\n").getBytes(StandardCharsets.UTF_8));
        if (contract.path("horizon_sessions").asInt() != horizon || current.size() != 267
            || new HashSet<>(current).size() != 267
            || !currentSchema.equals(contract.path("feature_schema_sha256").asText())
            || !ShockOnnxModel.hash(bytes).equals(contract.path("model_sha256").asText())
            || contract.path("class_scores_are_probabilities").asBoolean(true)
            || !contract.path("class_order").equals(mapper.valueToTree(List.of("bear", "sideway", "bull"))))
          throw new IllegalStateException("Invalid Ultra contract");
        if (columns != null && (!columns.equals(current) || !schema.equals(currentSchema)))
          throw new IllegalStateException("Ultra horizon feature schemas differ");
        columns = List.copyOf(current);
        schema = currentSchema;
        boundaries.put(horizon, LocalDate.parse(contract.path("asof_date").asText()));
        digests.put(horizon, ShockOnnxModel.hash((ShockOnnxModel.hash(bytes) + ShockOnnxModel.hash(metadata))
            .getBytes(StandardCharsets.UTF_8)));
        try (var options = new OrtSession.SessionOptions()) {
          options.setIntraOpNumThreads(2);
          options.setInterOpNumThreads(1);
          var session = environment.createSession(bytes, options);
          sessions.put(horizon, session);
          if (!session.getInputNames().equals(Set.of("features", "horizon_sigma", "previous_ema", "contiguous"))
              || !session.getOutputNames().containsAll(Set.of("class_scores", "ema", "raw_scores")))
            throw new IllegalStateException("Unexpected Ultra graph signature");
          var info = (TensorInfo) session.getInputInfo().get("features").getInfo();
          if (info.type != OnnxJavaType.DOUBLE || info.getShape().length != 2 || info.getShape()[1] != 267)
            throw new IllegalStateException("Unexpected Ultra feature tensor");
        }
      }
      names = Objects.requireNonNull(columns);
      featureSchema = Objects.requireNonNull(schema);
    } catch (Exception error) {
      close();
      throw new IllegalStateException("Cannot load original 267-feature ONNX bundle", error);
    }
  }

  public List<String> names() { return names; }
  public String featureSchema() { return featureSchema; }
  public String digest(int horizon) { return Objects.requireNonNull(digests.get(horizon)); }
  public LocalDate boundary(int horizon) { return Objects.requireNonNull(boundaries.get(horizon)); }
  public String modelId(int horizon) { return "vnindex-ultra-267-onnx-T" + horizon; }
  public String streamKey(int horizon) {
    return ShockOnnxModel.hash(("vnindex-ultra-267-v1:VNINDEX:" + horizon + ":" + digest(horizon))
        .getBytes(StandardCharsets.UTF_8));
  }

  public Prediction predict(double[] features, double sigma, int horizon, double[] previous, boolean contiguous)
      throws OrtException {
    if (!sessions.containsKey(horizon) || features.length != 267 || !Double.isFinite(sigma) || sigma <= 0)
      throw new IllegalArgumentException("INVALID_MODEL_INPUT");
    int present = 0;
    for (double value : features) {
      if (Double.isInfinite(value)) throw new IllegalArgumentException("INVALID_MODEL_INPUT");
      if (Double.isFinite(value)) present++;
    }
    if (present == 0) throw new IllegalArgumentException("INVALID_MODEL_INPUT");
    ShockOnnxModel.validate(previous);
    try (var x = OnnxTensor.createTensor(environment, new double[][] {features});
        var vol = OnnxTensor.createTensor(environment, new double[] {sigma});
        var state = OnnxTensor.createTensor(environment, new double[][] {previous});
        var carry = OnnxTensor.createTensor(environment, contiguous);
        var result = sessions.get(horizon).run(Map.of("features", x, "horizon_sigma", vol,
            "previous_ema", state, "contiguous", carry), Set.of("class_scores", "ema", "raw_scores"))) {
      double[] scores = ((double[][]) result.get("class_scores").orElseThrow().getValue())[0];
      double[] ema = ((double[][]) result.get("ema").orElseThrow().getValue())[0];
      double[] raw = ((double[][]) result.get("raw_scores").orElseThrow().getValue())[0];
      ShockOnnxModel.validate(scores);
      ShockOnnxModel.validate(ema);
      ShockOnnxModel.validate(raw);
      return new Prediction(scores, ema, raw);
    }
  }

  @PreDestroy public void close() {
    for (var session : sessions.values()) try { session.close(); } catch (OrtException ignored) { }
    sessions.clear();
  }
}
