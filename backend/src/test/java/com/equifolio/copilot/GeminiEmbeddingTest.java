package com.equifolio.copilot;
import com.fasterxml.jackson.databind.*;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.lang.reflect.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
class GeminiEmbeddingTest {
 @Test void geminiUsesRetrievalTasks1536DimensionsAndNormalizedVectors() throws Exception {
  var json=new ObjectMapper();var body=new AtomicReference<JsonNode>();var key=new AtomicReference<String>();
  var server=HttpServer.create(new InetSocketAddress("127.0.0.1",0),0);
  server.createContext("/embed",exchange->{
   body.set(json.readTree(exchange.getRequestBody()));key.set(exchange.getRequestHeaders().getFirst("x-goog-api-key"));
   var values=new double[1536];Arrays.fill(values,1.0);byte[] reply=json.writeValueAsBytes(Map.of("embedding",Map.of("values",values)));
   exchange.sendResponseHeaders(200,reply.length);exchange.getResponseBody().write(reply);exchange.close();
  });server.start();
  try {
   var service=new KnowledgeService(mock(JdbcTemplate.class),json);
   ReflectionTestUtils.setField(service,"embeddingProvider","gemini");ReflectionTestUtils.setField(service,"embeddingModel","gemini-embedding-001");ReflectionTestUtils.setField(service,"embeddingKey","test-key");
   ReflectionTestUtils.setField(service,"embeddingUrl","http://127.0.0.1:"+server.getAddress().getPort()+"/embed");
   var method=KnowledgeService.class.getDeclaredMethod("embed",String.class,boolean.class);method.setAccessible(true);
   for(boolean query:List.of(false,true)) {
    var vector=(float[])method.invoke(service,"Một câu hỏi về quỹ dự phòng",query);
    assertEquals(1536,vector.length);assertEquals(1536,body.get().path("outputDimensionality").asInt());
    assertEquals(query?"RETRIEVAL_QUERY":"RETRIEVAL_DOCUMENT",body.get().path("taskType").asText());
    assertEquals("models/gemini-embedding-001",body.get().path("model").asText());assertEquals("test-key",key.get());
    double norm=0;for(float v:vector)norm+=v*v;assertEquals(1,norm,.00001);
   }
  }finally{server.stop(0);}
 }
}
