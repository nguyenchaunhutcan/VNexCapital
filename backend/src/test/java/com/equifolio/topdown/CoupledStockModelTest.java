package com.equifolio.topdown;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.core.io.*;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class CoupledStockModelTest {
 @Test void originalGraphMatchesPythonForAThreeStockBatch()throws Exception{
  var mapper=new ObjectMapper();var ref=mapper.readTree(getClass().getResourceAsStream("/models/stock_coupled_reference.json"));
  try(var model=new CoupledStockModel(new DefaultResourceLoader(),mapper)){
   float[][] x=new float[3][61];for(int i=0;i<3;i++)for(int j=0;j<61;j++)x[i][j]=(float)ref.path("rows").get(i).path("features").get(j).asDouble();
   var market=mapper.convertValue(ref.path("market_scores"),new com.fasterxml.jackson.core.type.TypeReference<java.util.List<Double>>(){});
   var scores=model.predict(x,market);
   for(int i=0;i<3;i++){
    var expected=ref.path("rows").get(i).path("expected");
    assertEquals(expected.path("probabilities").get(1).asDouble(),scores.get(i).up(),1e-6);
    assertEquals(expected.path("alpha_score").get(0).asDouble(),scores.get(i).alpha(),1e-6);
    assertEquals(expected.path("coupled_rank_score").get(0).asDouble(),scores.get(i).rank(),1e-6);
   }
   x[0][0]=Float.NaN;assertThrows(IllegalArgumentException.class,()->model.predict(x,market));
   assertThrows(IllegalArgumentException.class,()->model.predict(new float[1][32],market));
  }
 }
 @Test void aChangedGraphFailsBeforeInference(){
  var real=new DefaultResourceLoader();ResourceLoader corrupt=new ResourceLoader(){
   public ClassLoader getClassLoader(){return real.getClassLoader();}
   public Resource getResource(String location){return location.endsWith("/model.onnx")?new ByteArrayResource(new byte[]{1,2,3}):real.getResource(location);}
  };
  assertThrows(IllegalStateException.class,()->new CoupledStockModel(corrupt,new ObjectMapper()));
 }
}
