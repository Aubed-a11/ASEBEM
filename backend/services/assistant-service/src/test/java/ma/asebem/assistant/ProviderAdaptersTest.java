package ma.asebem.assistant;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static org.assertj.core.api.Assertions.assertThat;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import ma.asebem.assistant.domain.Passage;
import ma.asebem.assistant.domain.Safety;
import ma.asebem.assistant.infrastructure.HttpEmbeddings;
import ma.asebem.assistant.infrastructure.HttpLanguageModel;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Connecteurs de l'assistant contre un faux fournisseur au format « chat completions » et « embeddings ». */
class ProviderAdaptersTest {
    private WireMockServer ai;

    @BeforeEach
    void setUp() {
        ai = new WireMockServer(WireMockConfiguration.options().dynamicPort());
        ai.start();
    }

    @AfterEach
    void tearDown() {
        ai.stop();
    }

    @Test
    void answerUsesOnlyProvidedPassagesAndStreamsTokens() {
        ai.stubFor(post("/chat/completions").willReturn(okJson(
            "{\"choices\":[{\"message\":{\"role\":\"assistant\",\"content\":\"La cotisation annuelle est de 100 DH.\"}}]}")));
        HttpLanguageModel model = new HttpLanguageModel(ai.baseUrl(), "cle", "modele-test");
        List<String> tokens = new ArrayList<>();
        String answer = model.answer(Safety.SYSTEM_PROMPT,
            List.of(new Passage(UUID.randomUUID(), "Règlement intérieur", "La cotisation annuelle est de 100 DH.", 1.0)),
            "Combien coûte la cotisation ?", tokens::add);

        assertThat(answer).isEqualTo("La cotisation annuelle est de 100 DH.");
        assertThat(String.join("", tokens)).isEqualTo(answer);
        ai.verify(postRequestedFor(urlEqualTo("/chat/completions"))
            .withHeader("Authorization", equalTo("Bearer cle"))
            .withRequestBody(matchingJsonPath("$.temperature", equalTo("0")))
            .withRequestBody(matchingJsonPath("$.messages[0].role", equalTo("system")))
            .withRequestBody(matchingJsonPath("$.messages[1].content", containing("Règlement intérieur"))));
    }

    @Test
    void embeddingsReturnAVectorOfTheRequestedSize() {
        StringBuilder v = new StringBuilder();
        for (int i = 0; i < 384; i++) v.append(i == 0 ? "" : ",").append("0.01");
        ai.stubFor(post("/embeddings").willReturn(okJson("{\"data\":[{\"embedding\":[" + v + "]}]}")));
        float[] vector = new HttpEmbeddings(ai.baseUrl(), "cle", "embed-test", 384).embed("titre de séjour");
        assertThat(vector).hasSize(384);
        ai.verify(postRequestedFor(urlEqualTo("/embeddings")).withRequestBody(matchingJsonPath("$.dimensions", equalTo("384"))));
    }
}
