package ma.asebem.assistant;

import static org.assertj.core.api.Assertions.assertThat;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

import java.util.List;
import java.util.UUID;
import ma.asebem.assistant.domain.Passage;
import ma.asebem.assistant.domain.Safety;
import ma.asebem.assistant.infrastructure.HttpLanguageModel;
import org.junit.jupiter.api.Test;

/** Contrôle du vrai fournisseur de l'assistant : une question dont la réponse est dans le passage fourni. */
class AssistantProviderLiveIT {
    // Un secret GitHub absent arrive comme chaîne vide
    private static boolean filled(String v) {
        return v != null && !v.isBlank();
    }

    @Test
    void realProviderAnswersFromThePassage() {
        String url = System.getenv("AI_BASE_URL");
        String key = System.getenv("AI_API_KEY");
        String model = System.getenv("AI_MODEL");
        assumeTrue(filled(url) && filled(key) && filled(model), "Fournisseur de l'assistant non configuré : test ignoré");
        String answer = new HttpLanguageModel(url, key, model).answer(Safety.SYSTEM_PROMPT,
            List.of(new Passage(UUID.randomUUID(), "Règlement intérieur", "La cotisation annuelle est de 100 DH.", 1.0)),
            "Combien coûte la cotisation annuelle ?", t -> { });
        assertThat(answer).contains("100");
    }
}
