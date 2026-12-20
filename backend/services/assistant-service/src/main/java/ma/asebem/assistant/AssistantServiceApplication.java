package ma.asebem.assistant;

import ma.asebem.assistant.application.IndexingJob;
import ma.asebem.assistant.domain.Embeddings;
import ma.asebem.assistant.domain.KnowledgeRetriever;
import ma.asebem.assistant.domain.LanguageModel;
import ma.asebem.assistant.infrastructure.ExtractiveModel;
import ma.asebem.assistant.infrastructure.FullTextRetriever;
import ma.asebem.assistant.infrastructure.HttpEmbeddings;
import ma.asebem.assistant.infrastructure.HttpLanguageModel;
import ma.asebem.assistant.infrastructure.VectorRetriever;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.jdbc.core.JdbcTemplate;

@SpringBootApplication(scanBasePackages = "ma.asebem")
@EntityScan("ma.asebem")
@EnableJpaRepositories(basePackages = "ma.asebem", considerNestedRepositories = true)
public class AssistantServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(AssistantServiceApplication.class, args);
    }

    /** Fournisseur du modèle interchangeable sans toucher au reste (§10.3). */
    @Bean
    LanguageModel languageModel(@Value("${asebem.ai.provider:extractive}") String provider, @Value("${asebem.ai.base-url:}") String url,
                                @Value("${asebem.ai.api-key:}") String key, @Value("${asebem.ai.model:}") String model) {
        return "http".equals(provider) ? new HttpLanguageModel(url, key, model) : new ExtractiveModel();
    }

    @Bean
    @ConditionalOnProperty(name = "asebem.ai.embeddings.enabled", havingValue = "true")
    Embeddings embeddings(@Value("${asebem.ai.base-url}") String url, @Value("${asebem.ai.api-key}") String key,
                          @Value("${asebem.ai.embeddings.model}") String model) {
        return new HttpEmbeddings(url, key, model, 384);
    }

    @Bean
    @ConditionalOnProperty(name = "asebem.ai.embeddings.enabled", havingValue = "true")
    IndexingJob indexingJob(JdbcTemplate jdbc, Embeddings embeddings) {
        return new IndexingJob(jdbc, embeddings);
    }

    /** Recherche vectorielle pgvector quand les embeddings sont actifs, plein texte sinon (patron Strategy). */
    @Bean
    KnowledgeRetriever retriever(JdbcTemplate jdbc, org.springframework.beans.factory.ObjectProvider<Embeddings> embeddings) {
        Embeddings e = embeddings.getIfAvailable();
        return e == null ? new FullTextRetriever(jdbc) : new VectorRetriever(jdbc, e::embed);
    }
}
