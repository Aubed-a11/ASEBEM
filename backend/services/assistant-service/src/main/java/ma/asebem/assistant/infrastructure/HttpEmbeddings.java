package ma.asebem.assistant.infrastructure;

import java.time.Duration;
import java.util.List;
import java.util.Map;
import ma.asebem.assistant.domain.Embeddings;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/** Adaptateur générique vers un point d'accès « /embeddings » (format répandu chez les fournisseurs). */
public class HttpEmbeddings implements Embeddings {
    private final RestClient client;
    private final String model;
    private final int dimensions;

    public HttpEmbeddings(String baseUrl, String apiKey, String model, int dimensions) {
        SimpleClientHttpRequestFactory f = new SimpleClientHttpRequestFactory();
        f.setConnectTimeout(Duration.ofSeconds(5));
        f.setReadTimeout(Duration.ofSeconds(30));
        this.client = RestClient.builder().baseUrl(baseUrl).requestFactory(f).defaultHeader("Authorization", "Bearer " + apiKey).build();
        this.model = model;
        this.dimensions = dimensions;
    }

    @Override
    @SuppressWarnings("unchecked")
    public float[] embed(String text) {
        Map<String, Object> res = client.post().uri("/embeddings")
            .body(Map.of("model", model, "input", text, "dimensions", dimensions)).retrieve().body(Map.class);
        List<Map<String, Object>> data = (List<Map<String, Object>>) res.get("data");
        List<Number> v = (List<Number>) data.get(0).get("embedding");
        float[] out = new float[v.size()];
        for (int i = 0; i < out.length; i++) out[i] = v.get(i).floatValue();
        return out;
    }
}
