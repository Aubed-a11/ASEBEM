package ma.asebem.assistant.infrastructure;

import java.util.List;
import java.util.Map;
import java.util.function.Consumer;
import ma.asebem.assistant.domain.LanguageModel;
import ma.asebem.assistant.domain.Passage;
import java.time.Duration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Adaptateur générique vers un fournisseur compatible « chat completions » (URL, modèle
 * et clé fournis par variables d'environnement). Le contrat doit exclure l'entraînement.
 */
public class HttpLanguageModel implements LanguageModel {
    private final RestClient client;
    private final String model;

    public HttpLanguageModel(String baseUrl, String apiKey, String model) {
        SimpleClientHttpRequestFactory f = new SimpleClientHttpRequestFactory();
        f.setConnectTimeout(Duration.ofSeconds(5));
        f.setReadTimeout(Duration.ofSeconds(45));
        this.client = RestClient.builder().baseUrl(baseUrl).requestFactory(f).defaultHeader("Authorization", "Bearer " + apiKey).build();
        this.model = model;
    }

    @Override
    public String name() {
        return "http:" + model;
    }

    @Override
    @SuppressWarnings("unchecked")
    public String answer(String systemPrompt, List<Passage> passages, String question, Consumer<String> onToken) {
        StringBuilder context = new StringBuilder();
        passages.forEach(p -> context.append("Source : ").append(p.title()).append("\n").append(p.text()).append("\n\n"));
        Map<String, Object> body = Map.of("model", model, "temperature", 0, "messages", List.of(
            Map.of("role", "system", "content", systemPrompt),
            Map.of("role", "user", "content", "Passages :\n" + context + "\nQuestion : " + question)));
        Map<String, Object> res = client.post().uri("/chat/completions").body(body).retrieve().body(Map.class);
        List<Map<String, Object>> choices = (List<Map<String, Object>>) res.get("choices");
        String text = (String) ((Map<String, Object>) choices.get(0).get("message")).get("content");
        for (String word : text.split("(?<=\\s)")) onToken.accept(word);
        return text;
    }
}
