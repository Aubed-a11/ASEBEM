package ma.asebem.assistant.domain;

/** Port vers le modèle d'embeddings (vecteurs de 384 dimensions, colonne pgvector). */
public interface Embeddings {
    float[] embed(String text);
}
