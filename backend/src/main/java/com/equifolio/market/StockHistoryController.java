package com.equifolio.market;

import com.equifolio.common.ApiResponse;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Locale;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

/** Read only, bounded history from the same internal prices used by the market table. */
@RestController
@RequestMapping("/api/v1/market")
public class StockHistoryController {
    private final JdbcTemplate jdbc;
    public StockHistoryController(JdbcTemplate jdbc) { this.jdbc = jdbc; }
    public record StockBar(LocalDate date, BigDecimal close,BigDecimal open,BigDecimal high,BigDecimal low,BigDecimal volume,String source,Boolean isFinal) {
        public StockBar(LocalDate date,BigDecimal close){this(date,close,null,null,null,null,"CLOSE_ONLY",null);}
        public StockBar(LocalDate date,BigDecimal close,BigDecimal open,BigDecimal high,BigDecimal low,BigDecimal volume,String source){this(date,close,open,high,low,volume,source,null);}
    }
    @GetMapping("/stock-history")
    public ResponseEntity<ApiResponse<List<StockBar>>> history(@RequestParam String ticker) {
        String clean = ticker.trim().toUpperCase(Locale.ROOT);
        if (!clean.matches("[A-Z0-9]{2,12}"))
            return ResponseEntity.badRequest().body(ApiResponse.error("Mã chứng khoán không hợp lệ."));
        var rows = jdbc.query("""
            SELECT trade_date,price,open_price,high_price,low_price,volume,source,is_final FROM (
              SELECT DISTINCT ON (trade_date) trade_date,price,open_price,high_price,low_price,volume,source,is_final
              FROM (
                SELECT b.trade_date,b.close_price AS price,b.open_price,b.high_price,b.low_price,b.volume,
                  b.provider AS source,true AS is_final,0 AS priority,b.updated_at AS observed_at
                FROM market_stock_daily_bars b WHERE b.ticker=?
                UNION ALL
                SELECT q.trade_date,q.price,q.open_price,q.high_price,q.low_price,q.volume,q.provider,q.is_final,
                  CASE WHEN q.trade_date=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date THEN -1 ELSE 1 END,
                  q.observed_at
                FROM market_equity_quotes q WHERE q.ticker=?
                UNION ALL
                SELECT p.trade_date,p.price,null,null,null,null,'CLOSE_ONLY',null,2,p.updated_at
                FROM market_prices p JOIN assets a ON a.ticker=p.ticker
                WHERE p.ticker=? AND a.asset_class='STOCK' AND p.price>0
                UNION ALL
                SELECT o.trade_date,o.price,null,null,null,null,'CLOSE_ONLY',null,3,o.updated_at
                FROM market_stock_observations o WHERE o.ticker=?
              ) observations
              ORDER BY trade_date DESC,priority,observed_at DESC LIMIT 800
            ) recent ORDER BY trade_date ASC
            """, (rs, n) -> new StockBar(rs.getDate(1).toLocalDate(), rs.getBigDecimal(2),rs.getBigDecimal(3),rs.getBigDecimal(4),rs.getBigDecimal(5),rs.getBigDecimal(6),rs.getString(7),rs.getObject(8,Boolean.class)), clean,clean,clean,clean);
        return ResponseEntity.ok().cacheControl(org.springframework.http.CacheControl.maxAge(java.time.Duration.ofMinutes(1)))
            .body(ApiResponse.success(rows));
    }
}
