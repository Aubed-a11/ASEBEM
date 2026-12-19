package ma.asebem.assistant.infrastructure;

import java.util.List;
import java.util.function.Function;
import ma.asebem.assistant.domain.KnowledgeRetriever;
import ma.asebem.assistant.domain.Passage;
import org.springframework.jdbc.core.JdbcTemplate;

/** Similarité vectorielle (pgvector, index HNSW) : 5 à 8 passages les plus proches (§10.2). */
public class VectorRetriever implements KnowledgeRetriever {
    private final JdbcTemplate jdbc;
    private final Function<String, float[]> embed;

    public VectorRetriever(JdbcTemplate jdbc, Function<String, float[]> embed) {
        this.jdbc = jdbc;
        this.embed = embed;
    }

    @Override
    public List<Passage> search(String question, boolean bureau, int limit) {
        float[] v = embed.apply(question);
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < v.length; i++) sb.append(i == 0 ? "" : ",").append(v[i]);
        sb.append(']');
        String sql = """
            select d.id, d.title, c.content, 1 - (c.embedding <=> ?::vector) as score
            from knowledge_chunk c join knowledge_document d on d.id = c.document_id
            where d.status = 'published' and (d.audience = 'members' or ?) and c.embedding is not null
            order by c.embedding <=> ?::vector limit ?""";
        return jdbc.query(sql, (rs, i) -> new Passage(rs.getObject(1, java.util.UUID.class), rs.getString(2), rs.getString(3), rs.getDouble(4)),
            sb.toString(), bureau, sb.toString(), limit);
    }
}
