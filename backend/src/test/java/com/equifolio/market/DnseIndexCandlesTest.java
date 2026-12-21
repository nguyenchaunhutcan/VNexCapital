package com.equifolio.market;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.lang.reflect.Field;
import java.net.http.*;
import java.util.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class DnseIndexCandlesTest {
    private Map<String,Object> sync(String extra) throws Exception {
        var service = new DnseMarketDataService(mock(AssetRepository.class), mock(MarketPriceRepository.class), new ObjectMapper());
        var client = mock(HttpClient.class);
        @SuppressWarnings("unchecked") HttpResponse<String> response = mock(HttpResponse.class);
        when(response.statusCode()).thenReturn(200);
        when(response.body()).thenReturn("{\"t\":[1793235600,1793322000],\"c\":[100,105],\"v\":[1000000,2000000]" + extra + "}");
        when(client.send(any(HttpRequest.class), org.mockito.ArgumentMatchers.<HttpResponse.BodyHandler<String>>any())).thenReturn(response);
        Field field = DnseMarketDataService.class.getDeclaredField("httpClient");field.setAccessible(true);field.set(service,client);
        var method=DnseMarketDataService.class.getDeclaredMethod("syncVNIndex");method.setAccessible(true);
        assertEquals(true,method.invoke(service));return service.getVNIndexSummary();
    }
    @Test void publishesActualOpenHighLowWithoutChangingCloseOrVolume() throws Exception {
        var summary=sync(",\"o\":[98,102],\"h\":[103,108],\"l\":[96,99]");
        var rows=(List<?>)summary.get("history");var first=(Map<?,?>)rows.getFirst();
        assertEquals(98.0,first.get("open"));assertEquals(103.0,first.get("high"));assertEquals(96.0,first.get("low"));
        assertEquals(100.0,first.get("close"));assertEquals(1.0,first.get("volumeM"));assertEquals(105.0,summary.get("currentPoints"));
    }
    @Test void missingOrInvalidOhlcKeepsObservedCloseWithoutInventingCandles() throws Exception {
        for (String extra:List.of("",",\"o\":[110,null],\"h\":[103,108],\"l\":[96,99]")) {
            var rows=(List<?>)sync(extra).get("history");
            for(Object row:rows){var bar=(Map<?,?>)row;assertFalse(bar.containsKey("open"));assertTrue(bar.containsKey("close"));}
        }
    }
}
