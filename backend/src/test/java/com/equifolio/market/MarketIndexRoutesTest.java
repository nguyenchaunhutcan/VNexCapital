package com.equifolio.market;

import com.equifolio.auth.*;
import com.equifolio.common.CorsConfig;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(MarketIndexController.class)
@Import({SecurityConfig.class, JwtAuthenticationFilter.class, JwtAuthenticationEntryPoint.class, CorsConfig.class})
class MarketIndexRoutesTest {
    @Autowired MockMvc mvc;
    @MockBean MarketIndexService indexes;
    @MockBean JwtTokenProvider tokens;
    @MockBean CustomUserDetailsService users;

    @Test void benchmarksArePublicReadOnly() throws Exception {
        when(indexes.history("VN30")).thenReturn(new MarketIndexService.Snapshot("VN30", "DNSE",
            LocalDate.parse("2026-11-06"), 1700, null, List.of(), false));
        mvc.perform(get("/api/v1/market/index-history?ticker=VN30"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.data.ticker").value("VN30"))
            .andExpect(jsonPath("$.data.currentPoints").value(1700));
        mvc.perform(post("/api/v1/market/index-history?ticker=VN30")).andExpect(status().isForbidden());
        verify(indexes, times(1)).history("VN30");
    }
}
