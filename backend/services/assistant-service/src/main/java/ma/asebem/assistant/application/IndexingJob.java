package ma.asebem.assistant.application;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.assistant.domain.Embeddings;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Indexation des textes officiels (§10.2, étape 2) : calcule les vecteurs des passages qui
 * n'en ont pas encore. Lancée régulièrement ; ne fait rien tant que les embeddings sont désactivés.
 */
public class IndexingJob {
    private static final Logger log = LoggerFactory.getLogger(IndexingJob.class);
    private final JdbcTemplate jdbc;
    private final Embeddings embeddings;

    public IndexingJob(JdbcTemplate jdbc, Embeddings embeddings) {
        this.jdbc = jdbc;
        this.embeddings = embeddings;
    }

    @org.springframework.scheduling.annotation.Scheduled(fixedDelayString = "${asebem.ai.indexing-delay-ms:300000}")
    public void run() {
        List<Map<String, Object>> rows = jdbc.queryForList("select id, content from knowledge_chunk where embedding is null limit 50");
        for (Map<String, Object> r : rows) {
            try {
                float[] v = embeddings.embed((String) r.get("content"));
                StringBuilder sb = new StringBuilder("[");
                for (int i = 0; i < v.length; i++) sb.append(i == 0 ? "" : ",").append(v[i]);
                jdbc.update("update knowledge_chunk set embedding = ?::vector where id = ?", sb.append(']').toString(), (UUID) r.get("id"));
            } catch (RuntimeException e) {
                log.warn("Indexation impossible pour le passage {}", r.get("id"), e);
                return; // fournisseur indisponible : nouvel essai au prochain passage
            }
        }
    }
}
