package com.equifolio.copilot;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import static org.mockito.Mockito.*;
class KnowledgeTitleIndexTest {
 @Test void titleAndContentAreIndexedTogether() {
  var jdbc=mock(JdbcTemplate.class);var service=new KnowledgeService(jdbc,new ObjectMapper());
  service.ingest(13L,new KnowledgeService.Document("Mục tiêu nghỉ hưu","Thông tin cá nhân","Tôi muốn có quỹ dự phòng riêng."));
  verify(jdbc).update(contains("INSERT INTO vector_store"),any(),eq("Tôi muốn có quỹ dự phòng riêng."),any(),isNull(),eq("Mục tiêu nghỉ hưu Tôi muốn có quỹ dự phòng riêng."));
 }
}
