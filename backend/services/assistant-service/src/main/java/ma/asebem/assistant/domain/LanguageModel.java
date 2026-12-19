package ma.asebem.assistant.domain;

import java.util.List;
import java.util.function.Consumer;

/**
 * Port vers le fournisseur de modèle de langage (§10.4, fournisseur à choisir).
 * Chaque fournisseur est branché par un adaptateur ; aucune clé d'API côté client.
 */
public interface LanguageModel {
    String name();

    String answer(String systemPrompt, List<Passage> passages, String question, Consumer<String> onToken);
}
