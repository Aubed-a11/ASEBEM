package ma.asebem.assistant.infrastructure;

import java.util.List;
import java.util.function.Consumer;
import ma.asebem.assistant.domain.LanguageModel;
import ma.asebem.assistant.domain.Passage;

/**
 * Adaptateur par défaut, sans fournisseur externe : renvoie le passage le plus pertinent.
 * Garantit zéro réponse inventée tant que le fournisseur n'est pas choisi par le Bureau.
 */
public class ExtractiveModel implements LanguageModel {
    @Override
    public String name() {
        return "extractive";
    }

    @Override
    public String answer(String systemPrompt, List<Passage> passages, String question, Consumer<String> onToken) {
        String text = passages.get(0).text();
        for (String word : text.split("(?<=\\s)")) onToken.accept(word);
        return text;
    }
}
