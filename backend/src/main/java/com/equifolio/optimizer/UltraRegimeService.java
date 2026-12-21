package com.equifolio.optimizer;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** Uses the existing atomic prediction ledger with a separate stream per graph. */
@Service
@ConditionalOnProperty(name = "ml.ultra-enabled", havingValue = "true")
public class UltraRegimeService {
  private static final Logger log = LoggerFactory.getLogger(UltraRegimeService.class);
  private final UltraOnnxModel model;
  private final UltraFeatureStore features;
  private final JdbcTemplate jdbc;
  private final TransactionTemplate transactions;
  private final ObjectMapper mapper;

  public UltraRegimeService(UltraOnnxModel model, UltraFeatureStore features, JdbcTemplate jdbc,
      TransactionTemplate transactions, ObjectMapper mapper) {
    this.model = model;
    this.features = features;
    this.jdbc = jdbc;
    this.mapper = mapper;
    this.transactions = new TransactionTemplate(Objects.requireNonNull(transactions.getTransactionManager()));
    this.transactions.setPropagationBehavior(org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);
  }

  public NativeRegimeForecast predict(int horizon) {
    return predict(horizon, ZonedDateTime.now(RegimeMarketData.ZONE));
  }

  @Async @EventListener(ApplicationReadyEvent.class)
  public void start() { refresh(); }

  @Scheduled(cron = "0 */15 15-18 * * MON-FRI", zone = "Asia/Ho_Chi_Minh")
  public synchronized void refresh() {
    for (int horizon : new int[] {20, 60, 120}) {
      var forecast = predict(horizon);
      if (!forecast.available()) log.info("267-feature ONNX T+{}: {}", horizon, forecast.status());
    }
  }

  NativeRegimeForecast predict(int horizon, ZonedDateTime now) {
    if (!Set.of(20, 60, 120).contains(horizon)) return NativeRegimeForecast.unavailable("UNSUPPORTED_HORIZON");
    try {
      LocalDate expected = RegimeMarketData.completedSession(now);
      if (expected.isBefore(model.boundary(horizon))) return NativeRegimeForecast.unavailable("MODEL_ASOF_IN_FUTURE");
      if (expected.isAfter(model.boundary(horizon).plusDays(90))) return NativeRegimeForecast.unavailable("REFIT_REQUIRED");
      var input = features.read(expected);
      var sessions = features.sessions(model.boundary(horizon), expected);
      return transactions.execute(status -> {
        var existing = jdbc.queryForList("SELECT last_session FROM ml_regime_streams WHERE stream_key=?", model.streamKey(horizon));
        LocalDate last = existing.isEmpty() || existing.getFirst().get("last_session") == null ? null
            : ((java.sql.Date) existing.getFirst().get("last_session")).toLocalDate();
        for (var day : sessions) {
          if (day.isBefore(expected) && (last == null || day.isAfter(last))) publish(features.read(day), horizon);
        }
        return publish(input, horizon);
      });
    } catch (IllegalArgumentException error) {
      String reason = error.getMessage();
      return NativeRegimeForecast.unavailable(reason != null && reason.matches("[A-Z_]{1,64}") ? reason : "INVALID_MODEL_INPUT");
    } catch (Exception error) {
      log.warn("267-feature ONNX prediction unavailable ({})", error.getClass().getSimpleName());
      return NativeRegimeForecast.unavailable("ONNX_UNAVAILABLE");
    }
  }

  private NativeRegimeForecast publish(UltraFeatureStore.Input input, int horizon) {
    try {
      String key = model.streamKey(horizon), bundle = model.digest(horizon);
      double sigma = input.sigma(horizon);
      String fingerprint = ShockOnnxModel.hash(mapper.writeValueAsBytes(List.of(
          input.session().toString(), input.previousSession().toString(), input.features(), sigma)));
      String policy = mapper.writeValueAsString(Map.of("engine", "onnxruntime-java-267",
          "model_id", model.modelId(horizon), "bundle_sha256", bundle, "horizon_sessions", horizon,
          "feature_schema_sha256", model.featureSchema()));
      jdbc.execute("SET LOCAL lock_timeout='15s'");
      jdbc.update("INSERT INTO ml_regime_streams(stream_key,asset,mode,policy) VALUES (?,'VNINDEX','live',?::jsonb) ON CONFLICT DO NOTHING", key, policy);
      var stream = jdbc.queryForMap("SELECT last_session,state FROM ml_regime_streams WHERE stream_key=? FOR UPDATE", key);
      var existing = jdbc.queryForList("SELECT input_sha256,bundle_sha256,previous_market_session,response FROM ml_regime_predictions WHERE stream_key=? AND session_date=?", key, input.session());
      if (!existing.isEmpty()) {
        var old = existing.getFirst();
        if (!fingerprint.equals(old.get("input_sha256")) || !bundle.equals(old.get("bundle_sha256"))
            || !input.previousSession().equals(((java.sql.Date) old.get("previous_market_session")).toLocalDate()))
          throw new IllegalArgumentException("PREDICTION_CONFLICT");
        return mapper.readValue(old.get("response").toString(), NativeRegimeForecast.class);
      }
      LocalDate last = stream.get("last_session") == null ? null : ((java.sql.Date) stream.get("last_session")).toLocalDate();
      if (last != null && !input.session().isAfter(last)) throw new IllegalArgumentException("OUT_OF_ORDER_SESSION");
      double[] previous = {1.0 / 3, 1.0 / 3, 1.0 / 3};
      if (stream.get("state") != null) {
        var state = mapper.readTree(stream.get("state").toString());
        if (last == null || !last.toString().equals(state.path("last_session").asText())
            || !bundle.equals(state.path("bundle_sha256").asText()))
          throw new IllegalArgumentException("INVALID_EMA_STATE");
        previous = mapper.convertValue(state.get("ema"), double[].class);
        ShockOnnxModel.validate(previous);
      } else if (last != null) throw new IllegalArgumentException("INVALID_EMA_STATE");
      boolean contiguous = last != null && last.equals(input.previousSession());
      var prediction = model.predict(input.features(), sigma, horizon, previous, contiguous);
      var scores = Arrays.stream(prediction.scores()).boxed().toList();
      var response = new NativeRegimeForecast(true, "READY", input.session().toString(), model.modelId(horizon),
          scores, scores.get(2) - scores.get(0), !contiguous, bundle);
      String json = mapper.writeValueAsString(response);
      String state = mapper.writeValueAsString(Map.of("last_session", input.session().toString(),
          "bundle_sha256", bundle, "ema", prediction.ema()));
      jdbc.update("""
          INSERT INTO ml_regime_predictions(stream_key,session_date,previous_market_session,input_sha256,
            bundle_sha256,raw_scores,ema_scores,final_scores,response)
          VALUES (?,?,?,?,?,?::jsonb,?::jsonb,?::jsonb,?::jsonb)
          """, key, input.session(), input.previousSession(), fingerprint, bundle,
          mapper.writeValueAsString(prediction.raw()), mapper.writeValueAsString(prediction.ema()),
          mapper.writeValueAsString(scores), json);
      jdbc.update("UPDATE ml_regime_streams SET last_session=?,state=?::jsonb WHERE stream_key=?", input.session(), state, key);
      return response;
    } catch (RuntimeException error) { throw error; }
    catch (Exception error) { throw new IllegalStateException("Ultra ONNX publication failed", error); }
  }
}
