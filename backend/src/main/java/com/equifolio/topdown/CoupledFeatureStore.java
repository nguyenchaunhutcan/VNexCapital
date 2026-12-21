package com.equifolio.topdown;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.LocalDate;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Service;

@Service
@ConditionalOnProperty(name="ml.stock-coupled-enabled",havingValue="true")
public class CoupledFeatureStore {
 public record Stock(String ticker,float[] features,double liquidity){}
 public record Batch(LocalDate session,List<Stock> stocks,List<String> excluded,String digest,int universeCount){}
 private final ResourceLoader resources;private final ObjectMapper mapper;private final CoupledStockModel model;private final String directory;
 public CoupledFeatureStore(ResourceLoader resources,ObjectMapper mapper,CoupledStockModel model,
   @Value("${ml.stock-coupled-feature-directory:}") String directory){this.resources=resources;this.mapper=mapper;this.model=model;this.directory=directory.endsWith("/")?directory:directory+"/";}
 public Batch read(LocalDate day){
  var resource=resources.getResource(directory+day+".json");
  if(directory.equals("/")||!resource.exists())throw new IllegalArgumentException("STOCK_FEATURES_PENDING");
  try(var stream=resource.getInputStream()){
   byte[] raw=stream.readNBytes(2_000_001);if(raw.length>2_000_000)throw new IllegalArgumentException("STOCK_FEATURES_INVALID");
   var root=mapper.readTree(raw);
   if(!"equifolio.stock-coupled-features/v1".equals(root.path("schema").asText())||!day.toString().equals(root.path("session").asText())
    ||!model.digest().equals(root.path("model_sha256").asText())||!model.schema().equals(root.path("feature_schema_sha256").asText())
    ||root.path("universe_count").asInt()!=119||!root.path("stocks").isArray())throw new IllegalArgumentException("STOCK_FEATURES_INVALID");
   var stocks=new ArrayList<Stock>();var seen=new HashSet<String>();
   for(var row:root.path("stocks")){
    String ticker=row.path("ticker").asText();var x=row.path("features");
    if(!model.universe().contains(ticker)||!seen.add(ticker)||!x.isArray()||x.size()!=61||!row.path("median_dvol20").isNumber())throw new IllegalArgumentException("STOCK_FEATURES_INVALID");
    float[] f=new float[61];for(int i=0;i<61;i++){if(!x.get(i).isNumber())throw new IllegalArgumentException("STOCK_FEATURES_INVALID");f[i]=(float)x.get(i).asDouble();if(!Float.isFinite(f[i]))throw new IllegalArgumentException("STOCK_FEATURES_INVALID");}
    double liquidity=row.path("median_dvol20").asDouble();if(!Double.isFinite(liquidity)||liquidity<=0)throw new IllegalArgumentException("STOCK_FEATURES_INVALID");
    stocks.add(new Stock(ticker,f,liquidity));
   }
   if(stocks.size()<30||stocks.size()>119||stocks.size()!=root.path("eligible_count").asInt())throw new IllegalArgumentException("STOCK_FEATURES_INVALID");
   var excluded=new ArrayList<>(model.universe());excluded.removeAll(seen);Collections.sort(excluded);
   return new Batch(day,List.copyOf(stocks),List.copyOf(excluded),CoupledStockModel.hash(raw),119);
  }catch(IllegalArgumentException ex){throw ex;}catch(Exception ex){throw new IllegalArgumentException("STOCK_FEATURES_INVALID",ex);}
 }
}
