package ma.asebem.assistant.domain;

import java.util.List;

/**
 * Patron Strategy : recherche des passages utiles. Deux stratégies : plein texte
 * PostgreSQL (par défaut) et similarité vectorielle pgvector (quand les embeddings sont actifs).
 * Un texte réservé au Bureau n'est jamais renvoyé pour un membre.
 */
public interface KnowledgeRetriever {
    List<Passage> search(String question, boolean bureau, int limit);
}
