package com.equifolio.market;

import com.equifolio.common.ApiResponse;
import org.springframework.web.bind.annotation.*;

/** Index points are observations, never tradable portfolio assets. */
@RestController
@RequestMapping("/api/v1/market")
public class MarketIndexController {
    private final MarketIndexService indexes;
    public MarketIndexController(MarketIndexService indexes) { this.indexes = indexes; }

    @GetMapping("/index-history")
    public ApiResponse<MarketIndexService.Snapshot> history(@RequestParam String ticker) {
        return ApiResponse.success(indexes.history(ticker));
    }
}
