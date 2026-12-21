package com.equifolio.market;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import com.fasterxml.jackson.databind.ObjectMapper;
import static org.junit.jupiter.api.Assertions.*;
@EnabledIfEnvironmentVariable(named="EQUIFOLIO_GOLD_TEST_URL",matches="jdbc:postgresql:.*")
class BenchmarkArchiveDatabaseTest {
 @Test void fullArchiveSurvivesRollingPublicationAndRepeatedReadDoesNotPublish() {
  var url=System.getenv("EQUIFOLIO_GOLD_TEST_URL");var user=System.getenv().getOrDefault("DB_USER","postgres");var password=System.getenv("DB_PASSWORD");
  var admin=new JdbcTemplate(new DriverManagerDataSource(url,user,password));var schema="benchmark_archive_"+UUID.randomUUID().toString().replace("-","");admin.execute("CREATE SCHEMA "+schema);
  try {
   var jdbc=new JdbcTemplate(new DriverManagerDataSource(url+"?currentSchema="+schema+",public",user,password));
   jdbc.execute("CREATE SEQUENCE benchmark_generation; CREATE SEQUENCE performance_input_version; CREATE TABLE benchmark_versions(generation BIGINT PRIMARY KEY,checksum TEXT); CREATE TABLE benchmark_daily(generation BIGINT,price_date DATE,close NUMERIC(19,6)); CREATE TABLE benchmark_head(singleton BOOLEAN PRIMARY KEY,generation BIGINT); CREATE TABLE users(id BIGINT); CREATE TABLE performance_dirty(user_id BIGINT PRIMARY KEY,input_version BIGINT DEFAULT nextval('performance_input_version'),dirty_from DATE,requested_at TIMESTAMP,retry_after TIMESTAMP);");
   var store=new BenchmarkStore(jdbc,new ObjectMapper());
   store.publish(List.of(Map.of("date","2020-01-02","close",966.67),Map.of("date","2026-10-29","close",1755.61)));
   store.publish(List.of(Map.of("date","2026-10-29","close",1755.61),Map.of("date","2026-10-30","close",1741.62)));
   assertEquals(3,jdbc.queryForObject("SELECT count(*) FROM benchmark_daily JOIN benchmark_head USING(generation)",Integer.class));
   var head=jdbc.queryForObject("SELECT generation FROM benchmark_head",Long.class);
   store.publish(List.of(Map.of("date","2026-10-30","close",1741.62)));
   assertEquals(head,jdbc.queryForObject("SELECT generation FROM benchmark_head",Long.class));
  } finally {admin.execute("DROP SCHEMA "+schema+" CASCADE");}
 }
}
