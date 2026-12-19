package ma.asebem.assistant.infrastructure;

import java.util.List;
import ma.asebem.assistant.domain.KnowledgeRetriever;
import ma.asebem.assistant.domain.Passage;
import org.springframework.jdbc.core.JdbcTemplate;

/** Recherche plein texte PostgreSQL, configuration française. */
public class FullTextRetriever implements KnowledgeRetriever {
    private final JdbcTemplate jdbc;

    public FullTextRetriever(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Passage> search(String question, boolean bureau, int limit) {
        String sql = """
            select d.id, d.title, c.content, ts_rank(to_tsvector('french', c.content), plainto_tsquery('french', ?)) as score
            from knowledge_chunk c join knowledge_document d on d.id = c.document_id
            where d.status = 'published' and (d.audience = 'members' or ?)
              and to_tsvector('french', c.content) @@ plainto_tsquery('french', ?)
            order by score desc limit ?""";
        return jdbc.query(sql, (rs, i) -> new Passage(rs.getObject(1, java.util.UUID.class), rs.getString(2), rs.getString(3), rs.getDouble(4)),
            question, bureau, question, limit);
    }
}
