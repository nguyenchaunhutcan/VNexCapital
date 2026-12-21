package com.equifolio.market;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.math.BigDecimal;
import java.time.LocalDate;

@Repository
public class BenchmarkStore {
    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;
    public BenchmarkStore(JdbcTemplate jdbc,ObjectMapper mapper) {this.jdbc=jdbc;this.mapper=mapper;}
    @Transactional
    public void publish(List<Map<String,Object>> history) {
        try {
            jdbc.execute("SELECT pg_advisory_xact_lock(734921)");
            var previous=jdbc.query("SELECT price_date,close FROM benchmark_daily JOIN benchmark_head USING(generation) ORDER BY price_date",
                (rs,n)->Map.<String,Object>of("date",rs.getString(1),"close",rs.getBigDecimal(2)));
            var rows=mergeHistory(previous,history);
            String json=mapper.writeValueAsString(rows);
            String checksum=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(json.getBytes(StandardCharsets.UTF_8)));
            var current=jdbc.query("SELECT v.checksum FROM benchmark_head h JOIN benchmark_versions v USING(generation)",(rs,n)->rs.getString(1));
            if(!current.isEmpty()&&checksum.equals(current.getFirst()))return;
            Long version=jdbc.queryForObject("SELECT nextval('benchmark_generation')",Long.class);
            jdbc.update("INSERT INTO benchmark_versions(generation,checksum) VALUES (?,?)",version,checksum);
            jdbc.update("""
                INSERT INTO benchmark_daily(generation,price_date,close)
                SELECT ?,r.date,r.close FROM jsonb_to_recordset(?::jsonb) AS r(date date,close numeric)
                """,version,json);
            jdbc.update("""
                INSERT INTO performance_dirty(user_id,dirty_from)
                SELECT id,COALESCE((SELECT min(price_date) FROM benchmark_daily WHERE generation=?),CURRENT_DATE) FROM users
                ON CONFLICT(user_id) DO UPDATE SET input_version=nextval('performance_input_version'),
                dirty_from=LEAST(performance_dirty.dirty_from,EXCLUDED.dirty_from),requested_at=now(),retry_after=now()
                """,version);
            jdbc.update("INSERT INTO benchmark_head(singleton,generation) VALUES (true,?) ON CONFLICT(singleton) DO UPDATE SET generation=EXCLUDED.generation",version);
        } catch (RuntimeException e) {throw e;} catch(Exception e) {throw new IllegalStateException("Could not publish benchmark",e);}
    }

    /** Rolling provider windows update observed dates without truncating the archive. */
    static List<Map<String,Object>> mergeHistory(List<Map<String,Object>> previous,List<Map<String,Object>> incoming) {
        var prices=new TreeMap<LocalDate,BigDecimal>();
        for(var series:List.of(previous,incoming)) for(var row:series) {
            LocalDate day=LocalDate.parse(row.get("date").toString());
            BigDecimal close=new BigDecimal(row.get("close").toString()).stripTrailingZeros();
            if(close.signum()<=0)throw new IllegalArgumentException("Invalid benchmark close");
            prices.put(day,close);
        }
        return prices.entrySet().stream().map(p->Map.<String,Object>of("date",p.getKey().toString(),"close",p.getValue())).toList();
    }
}
