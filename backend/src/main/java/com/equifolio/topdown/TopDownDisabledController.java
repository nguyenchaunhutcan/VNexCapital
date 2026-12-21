package com.equifolio.topdown;

import com.equifolio.common.ApiResponse;
import java.util.List;
import java.util.Map;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Returns a structured unavailable payload when the experimental stock-coupled model is disabled. */
@RestController
@RequestMapping("/api/v1/research/top-down")
@ConditionalOnProperty(name = "ml.stock-coupled-enabled", havingValue = "false", matchIfMissing = true)
public class TopDownDisabledController {

    private static Map<String, Object> disabledSignal() {
        return Map.of(
                "available", false,
                "status", "FEATURE_DISABLED",
                "session", "",
                "action", "UNAVAILABLE",
                "tier", "UNAVAILABLE",
                "aligned", false,
                "reasons", List.of("FEATURE_DISABLED"),
                "policyVersion", "disabled");
    }

    @GetMapping("/signals")
    public ResponseEntity<ApiResponse<Map<String, Object>>> signals() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(disabledSignal()));
    }

    @GetMapping("/ranking")
    public ResponseEntity<ApiResponse<Map<String, Object>>> ranking() {
        Map<String, Object> payload = Map.ofEntries(
                Map.entry("available", false),
                Map.entry("status", "FEATURE_DISABLED"),
                Map.entry("session", ""),
                Map.entry("horizonSessions", 20),
                Map.entry("modelId", ""),
                Map.entry("modelCutoff", ""),
                Map.entry("universeCount", 119),
                Map.entry("eligibleCount", 0),
                Map.entry("excludedTickers", List.of()),
                Map.entry("action", "UNAVAILABLE"),
                Map.entry("reasons", List.of("FEATURE_DISABLED")),
                Map.entry("market", disabledSignal()),
                Map.entry("rows", List.of()),
                Map.entry("selectedTickers", List.of()),
                Map.entry("evaluationStatus", "DISABLED"),
                Map.entry("modelSha256", ""));
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.success(payload));
    }
}
