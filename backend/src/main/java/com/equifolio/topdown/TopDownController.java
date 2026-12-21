package com.equifolio.topdown;

import com.equifolio.common.ApiResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/v1/research/top-down")
@ConditionalOnProperty(name="ml.stock-coupled-enabled",havingValue="true")
public class TopDownController {
 private final MarketConvictionService market;private final TopDownRankingService stocks;
 public TopDownController(MarketConvictionService market,TopDownRankingService stocks){this.market=market;this.stocks=stocks;}
 @GetMapping("/signals") public ResponseEntity<ApiResponse<MarketConvictionService.Signal>> signals(){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(market.current()));}
 @GetMapping("/ranking") public ResponseEntity<ApiResponse<TopDownRankingService.Ranking>> ranking(){return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(ApiResponse.success(stocks.current()));}
 @RequestMapping(value={"/signals","/ranking"},method={RequestMethod.POST,RequestMethod.PUT,RequestMethod.PATCH,RequestMethod.DELETE})
 public ResponseEntity<ApiResponse<Void>> readOnly(){return ResponseEntity.status(405).cacheControl(CacheControl.noStore()).body(ApiResponse.error("Chỉ hỗ trợ xem dữ liệu."));}
}
