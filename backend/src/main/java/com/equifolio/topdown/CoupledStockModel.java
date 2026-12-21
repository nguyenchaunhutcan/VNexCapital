package com.equifolio.topdown;

import ai.onnxruntime.*;
import com.fasterxml.jackson.databind.*;
import jakarta.annotation.PreDestroy;
import java.util.*;
import java.security.MessageDigest;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Service;

@Service
@ConditionalOnProperty(name="ml.stock-coupled-enabled",havingValue="true")
public class CoupledStockModel implements AutoCloseable {
 private final OrtEnvironment environment=OrtEnvironment.getEnvironment();
 private final OrtSession session;
 private final JsonNode contract;
 public CoupledStockModel(ResourceLoader resources,ObjectMapper mapper){
  OrtSession loaded=null;
  try{
   String prefix="classpath:models/stock-coupled/";
   JsonNode checks;try(var in=resources.getResource(prefix+"checksums.json").getInputStream()){checks=mapper.readTree(in);}
   var payloads=new HashMap<String,byte[]>();
   for(var it=checks.fields();it.hasNext();){var e=it.next();if(!e.getKey().matches("[a-zA-Z0-9_.-]+"))throw new IllegalStateException("Invalid bundle path");
    try(var in=resources.getResource(prefix+e.getKey()).getInputStream()){byte[] raw=in.readAllBytes();if(!hash(raw).equals(e.getValue().asText()))throw new IllegalStateException("Stock model checksum mismatch");payloads.put(e.getKey(),raw);}}
   contract=mapper.readTree(payloads.get("contract.json"));
   var names=new ArrayList<String>();contract.path("features").forEach(n->names.add(n.asText()));
   if(names.size()!=61||new HashSet<>(names).size()!=61||contract.path("horizon_sessions").asInt()!=20
     ||!hash((String.join("\n",names)+"\n").getBytes(java.nio.charset.StandardCharsets.UTF_8)).equals(schema())
     ||!hash(payloads.get("model.onnx")).equals(digest()))throw new IllegalStateException("Invalid 61-feature contract");
   try(var options=new OrtSession.SessionOptions()){
    options.setIntraOpNumThreads(1);options.setInterOpNumThreads(1);
    loaded=environment.createSession(payloads.get("model.onnx"),options);
   }
   if(!loaded.getInputNames().equals(Set.of("stock_features","vnindex_scores"))
     ||!loaded.getOutputNames().containsAll(Set.of("probabilities","alpha_score","coupled_rank_score")))throw new IllegalStateException("Invalid stock graph signature");
   session=loaded;
  }catch(Exception ex){if(loaded!=null)try{loaded.close();}catch(Exception ignored){}throw new IllegalStateException("Cannot load coupled stock graph",ex);}
 }
 public String digest(){return contract.path("model_sha256").asText();}
 public String schema(){return contract.path("feature_schema_sha256").asText();}
 public String id(){return contract.path("model_id").asText();}
 public String cutoff(){return contract.path("asof_date").asText();}
 public Set<String> universe(){var result=new HashSet<String>();contract.path("universe").forEach(t->result.add(t.asText()));return Set.copyOf(result);}
 public int index(String name){for(int i=0;i<61;i++)if(name.equals(contract.path("features").get(i).asText()))return i;throw new IllegalArgumentException("Unknown stock feature");}
 public record Scores(double up,double alpha,double rank){}
 public List<Scores> predict(float[][] stock,List<Double> market){
  if(stock.length<1||stock.length>119||market.size()!=3)throw new IllegalArgumentException("Invalid stock batch");
  double sum=0;for(double v:market){if(!Double.isFinite(v)||v<0||v>1)throw new IllegalArgumentException("Invalid market score");sum+=v;}
  if(Math.abs(sum-1)>1e-6)throw new IllegalArgumentException("Invalid market scores");
  float[][] context=new float[stock.length][3];
  for(int i=0;i<stock.length;i++){
   if(stock[i].length!=61)throw new IllegalArgumentException("Invalid stock feature width");
   for(float v:stock[i])if(!Float.isFinite(v))throw new IllegalArgumentException("Nonfinite stock input");
   for(int j=0;j<3;j++)context[i][j]=market.get(j).floatValue();
  }
  try(var x=OnnxTensor.createTensor(environment,stock);var m=OnnxTensor.createTensor(environment,context);
    var result=session.run(Map.of("stock_features",x,"vnindex_scores",m),Set.of("probabilities","alpha_score","coupled_rank_score"))){
   float[][] p=(float[][])result.get("probabilities").orElseThrow().getValue();
   float[][] a=(float[][])result.get("alpha_score").orElseThrow().getValue();
   float[][] r=(float[][])result.get("coupled_rank_score").orElseThrow().getValue();
   if(p.length!=stock.length||a.length!=stock.length||r.length!=stock.length)throw new IllegalStateException("Wrong graph batch size");
   var scores=new ArrayList<Scores>();
   for(int i=0;i<stock.length;i++){
    if(p[i].length!=2||a[i].length!=1||r[i].length!=1||!Float.isFinite(p[i][1])||!Float.isFinite(a[i][0])||!Float.isFinite(r[i][0])
      ||p[i][0]<0||p[i][1]<0||p[i][1]>1||Math.abs(p[i][0]+p[i][1]-1)>1e-5)throw new IllegalStateException("Invalid stock scores");
    scores.add(new Scores(p[i][1],a[i][0],r[i][0]));
   }return List.copyOf(scores);
  }catch(OrtException ex){throw new IllegalStateException("Stock inference unavailable",ex);}
 }
 public static String hash(byte[] raw){try{return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(raw));}catch(Exception ex){throw new IllegalStateException(ex);}}
 @PreDestroy public void close(){try{session.close();}catch(Exception ignored){}}
}
