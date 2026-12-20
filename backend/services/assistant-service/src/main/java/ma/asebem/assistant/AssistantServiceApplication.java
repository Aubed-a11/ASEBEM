package ma.asebem.assistant;

import ma.asebem.assistant.domain.KnowledgeRetriever;
import ma.asebem.assistant.domain.LanguageModel;
import ma.asebem.assistant.infrastructure.ExtractiveModel;
import ma.asebem.assistant.infrastructure.FullTextRetriever;
import ma.asebem.assistant.infrastructure.HttpLanguageModel;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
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

    @Bean
    KnowledgeRetriever retriever(JdbcTemplate jdbc) {
        return new FullTextRetriever(jdbc);
    }

    /** Fournisseur interchangeable sans toucher au reste (§10.3). */
    @Bean
    LanguageModel languageModel(@Value("${asebem.ai.provider:extractive}") String provider, @Value("${asebem.ai.base-url:}") String url,
                                @Value("${asebem.ai.api-key:}") String key, @Value("${asebem.ai.model:}") String model) {
        return "http".equals(provider) ? new HttpLanguageModel(url, key, model) : new ExtractiveModel();
    }
}
