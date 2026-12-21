package com.equifolio.market;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.InputStream;
import java.net.URI;
import java.net.http.*;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/** Read-only, bounded provider cache for the two additional market benchmarks. */
@Service
public class MarketIndexService {
    private static final ZoneId ZONE = ZoneId.of("Asia/Ho_Chi_Minh");
    private final ObjectMapper json;
    private final Clock clock;
    private final HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    private final Map<String, Cached> cache = new HashMap<>();
    private record Cached(Instant expires, Snapshot value) {}
    public record Bar(LocalDate date, double close, Double open, Double high, Double low, Double volume) {}
    public record Snapshot(String ticker, String source, LocalDate latestDate, double currentPoints,
                           Double changePercent, List<Bar> history, boolean stale) {}

    @org.springframework.beans.factory.annotation.Autowired
    public MarketIndexService(ObjectMapper json) { this(json, Clock.systemUTC()); }
    MarketIndexService(ObjectMapper json, Clock clock) { this.json = json; this.clock = clock; }

    // Only two allowed keys. Coalesce concurrent requests and cache failures to bound provider load.
    public synchronized Snapshot history(String ticker) {
        String symbol = ticker.trim().toUpperCase(Locale.ROOT);
        if (!Set.of("VN30", "VN100").contains(symbol))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Chọn chỉ số VN30 hoặc VN100.");
        Instant now = clock.instant();
        Cached hit = cache.get(symbol);
        if (hit != null && now.isBefore(hit.expires())) {
            if (hit.value() == null) throw unavailable();
            return hit.value();
        }
        try {
            Snapshot value = download(symbol);
            cache.put(symbol, new Cached(now.plusSeconds(900), value));
            return value;
        } catch (Exception error) {
            if (error instanceof InterruptedException) Thread.currentThread().interrupt();
            Snapshot previous = hit == null ? null : hit.value();
            Snapshot fallback = previous == null ? null : new Snapshot(previous.ticker(), previous.source(),
                previous.latestDate(), previous.currentPoints(), previous.changePercent(), previous.history(), true);
            cache.put(symbol, new Cached(now.plusSeconds(60), fallback));
            if (fallback != null) return fallback;
            throw unavailable();
        }
    }

    Snapshot download(String symbol) throws Exception {
        LocalDate today = LocalDate.now(clock.withZone(ZONE));
        long from = today.minusDays(900).atStartOfDay(ZONE).toEpochSecond();
        long to = clock.instant().getEpochSecond();
        URI url = URI.create("https://services.entrade.com.vn/chart-api/v2/ohlcs/index?symbol=" + symbol
            + "&resolution=1D&from=" + from + "&to=" + to);
        var request = HttpRequest.newBuilder(url).timeout(Duration.ofSeconds(25))
            .header("User-Agent", "VNexCapital/1.0").GET().build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofInputStream());
        try (InputStream body = response.body()) {
            if (response.statusCode() != 200) throw new IllegalStateException("Index provider unavailable");
            byte[] bytes = body.readNBytes(2_000_001);
            if (bytes.length > 2_000_000) throw new IllegalStateException("Index history too large");
            return parse(symbol, json.readTree(bytes), today);
        }
    }

    static Snapshot parse(String symbol, JsonNode root, LocalDate today) {
        int n = root.path("t").size();
        if (!root.path("t").isArray() || n < 1 || n > 1000)
            throw new IllegalStateException("Invalid index history");
        for (String key : List.of("o", "h", "l", "c", "v"))
            if (!root.path(key).isArray() || root.path(key).size() != n)
                throw new IllegalStateException("Invalid index arrays");
        var bars = new TreeMap<LocalDate, Bar>();
        for (int i = 0; i < n; i++) {
            if (!root.path("t").get(i).isIntegralNumber()) throw new IllegalStateException("Invalid session");
            LocalDate day = Instant.ofEpochSecond(root.path("t").get(i).asLong()).atZone(ZONE).toLocalDate();
            if (day.isAfter(today) || day.isBefore(today.minusDays(900))) continue;
            double[] p = new double[5];
            int j = 0;
            for (String key : List.of("o", "h", "l", "c", "v")) {
                JsonNode value = root.path(key).get(i);
                if (!value.isNumber() || !Double.isFinite(value.asDouble())) throw new IllegalStateException("Invalid price");
                p[j++] = value.asDouble();
            }
            if (Math.min(Math.min(p[0], p[1]), Math.min(p[2], p[3])) <= 0 || p[4] < 0
                || p[1] < Math.max(p[0], p[3]) || p[2] > Math.min(p[0], p[3]) || p[1] < p[2])
                throw new IllegalStateException("Invalid OHLCV");
            if (bars.putIfAbsent(day, new Bar(day, p[3], p[0], p[1], p[2], p[4])) != null)
                throw new IllegalStateException("Duplicate session");
        }
        List<Bar> history = List.copyOf(bars.values());
        if (history.isEmpty()) throw new IllegalStateException("Empty index history");
        Bar last = history.getLast();
        Double change = history.size() < 2 ? null : (last.close() / history.get(history.size() - 2).close() - 1) * 100;
        return new Snapshot(symbol, "DNSE", last.date(), last.close(), change, history, false);
    }

    private static ResponseStatusException unavailable() {
        return new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Chưa tải được dữ liệu chỉ số. Vui lòng thử lại.");
    }
}
