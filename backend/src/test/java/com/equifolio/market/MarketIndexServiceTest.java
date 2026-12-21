package com.equifolio.market;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class MarketIndexServiceTest {
    private final ObjectMapper json = new ObjectMapper();
    private final LocalDate today = LocalDate.of(2026, 11, 8);
    private final Clock clock = Clock.fixed(Instant.parse("2026-11-08T03:00:00Z"), ZoneOffset.UTC);
    private final String payload = "{\"t\":[1793926800,1794013200],\"o\":[1700,1710],\"h\":[1720,1730],\"l\":[1690,1700],\"c\":[1710,1720],\"v\":[10,20]}";

    @Test void pointsRemainInIndexUnitsAndHistoryHasRealCandles() throws Exception {
        var value = MarketIndexService.parse("VN30", json.readTree(payload), today);
        assertEquals(1720, value.currentPoints());
        assertEquals(2, value.history().size());
        assertEquals(1730, value.history().getLast().high());
        assertEquals((1720.0 / 1710 - 1) * 100, value.changePercent(), 1e-8);
        assertFalse(value.stale());
    }
    @Test void invalidOhlcAndArrayLengthsAreRejected() throws Exception {
        assertThrows(IllegalStateException.class, () -> MarketIndexService.parse("VN30", json.readTree(payload.replace("1730", "1600")), today));
        assertThrows(IllegalStateException.class, () -> MarketIndexService.parse("VN30", json.readTree(payload.replace("[10,20]", "[10]")), today));
    }
    @Test void invalidSymbolsAreRejectedBeforeProvider() throws Exception {
        var service = spy(new MarketIndexService(json, clock));
        for (String ticker : new String[]{"FPT", "E1VFVN30", "https://example.com", "'", "VNINDEX"})
            assertThrows(ResponseStatusException.class, () -> service.history(ticker));
        verify(service, never()).download(anyString());
    }
    @Test void concurrentRepeatedReadsShareTheCacheAndDoNotWriteFinancialData() throws Exception {
        var service = spy(new MarketIndexService(json, clock));
        var value = MarketIndexService.parse("VN100", json.readTree(payload), today);
        doReturn(value).when(service).download("VN100");
        assertSame(value, service.history(" vn100 "));
        assertSame(value, service.history("VN100"));
        verify(service, times(1)).download("VN100");
    }
    @Test void failuresAreNegativelyCached() throws Exception {
        var service = spy(new MarketIndexService(json, clock));
        doThrow(new IllegalStateException("offline")).when(service).download("VN30");
        assertThrows(ResponseStatusException.class, () -> service.history("VN30"));
        assertThrows(ResponseStatusException.class, () -> service.history("VN30"));
        verify(service, times(1)).download("VN30");
    }
}
