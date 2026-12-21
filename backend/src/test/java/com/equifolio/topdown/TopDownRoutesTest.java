package com.equifolio.topdown;
import com.equifolio.auth.*;
import com.equifolio.common.CorsConfig;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.*;
import static org.mockito.Mockito.*;

@WebMvcTest(controllers=TopDownController.class,properties="ml.stock-coupled-enabled=true")
@Import({SecurityConfig.class,JwtAuthenticationFilter.class,JwtAuthenticationEntryPoint.class,CorsConfig.class})
class TopDownRoutesTest {
 @Autowired MockMvc mvc;@MockBean MarketConvictionService market;@MockBean TopDownRankingService stocks;
 @MockBean JwtTokenProvider tokens;@MockBean CustomUserDetailsService users;
 @Test void anonymousCannotReadAndAuthenticatedReadDoesNotExposeAnExecutionRoute()throws Exception{
  mvc.perform(get("/api/v1/research/top-down/ranking")).andExpect(status().isUnauthorized());verifyNoInteractions(stocks);
  mvc.perform(get("/api/v1/research/top-down/ranking").with(user("researcher"))).andExpect(status().isOk()).andExpect(header().string("Cache-Control","no-store"));
  mvc.perform(post("/api/v1/research/top-down/ranking").with(user("researcher")).with(csrf())).andExpect(status().isMethodNotAllowed());
 }
}
