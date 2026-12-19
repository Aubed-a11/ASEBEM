package ma.asebem.member.it;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.List;
import java.util.UUID;
import ma.asebem.common.domain.MemberStatus;
import ma.asebem.common.event.Topics;
import ma.asebem.common.outbox.OutboxRelay;
import ma.asebem.common.outbox.OutboxRepository;
import ma.asebem.member.application.MembershipFacade;
import ma.asebem.member.domain.PaymentMethod;
import ma.asebem.member.domain.ProductCode;
import ma.asebem.member.infrastructure.persistence.Repositories.ReceiptRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.testcontainers.containers.KafkaContainer;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

/**
 * Test d'intégration : vraie base PostgreSQL et vrai Kafka (Testcontainers).
 * Parcours : inscription, paiement 200 + 100 DH, matricule, deux reçus, événements outbox.
 */
@Testcontainers
@SpringBootTest(properties = {"eureka.client.enabled=false", "asebem.outbox.delay-ms=100"})
class MembershipFlowIT {
    @Container @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16-alpine");

    @Container @ServiceConnection
    static KafkaContainer kafka = new KafkaContainer(DockerImageName.parse("confluentinc/cp-kafka:7.6.1"));

    @Autowired MembershipFacade facade;
    @Autowired ReceiptRepository receipts;
    @Autowired OutboxRepository outbox;
    @Autowired OutboxRelay relay;

    @Test
    void newMemberPaysThenGetsMatriculeAndTwoReceipts() throws Exception {
        UUID userId = UUID.randomUUID();
        facade.register(userId, "bene@example.com", "Bénédicte", "Houngbo", "+212600000001", "sec-oujda", "Oujda", "ENSA", "Génie industriel", null);
        assertThat(facade.member(userId).getStatus()).isEqualTo(MemberStatus.CREATED);

        var init = facade.initiate(userId, List.of(ProductCode.COTISATION, ProductCode.ADHESION), PaymentMethod.TRANSFER);
        assertThat(init.payments()).hasSize(2);
        assertThat(init.payments().get(0).getProduct()).isEqualTo(ProductCode.ADHESION);

        UUID cityTreasurer = UUID.randomUUID();
        for (var p : init.payments()) facade.treasurerValidate(p.getId(), cityTreasurer, true);

        var member = facade.member(userId);
        assertThat(member.getMatricule()).matches("ASEBEM-\\d{4}-\\d{4}");
        assertThat(member.getStatus()).isEqualTo(MemberStatus.UP_TO_DATE);
        assertThat(receipts.findByMemberIdOrderByIssuedAtDesc(member.getId())).hasSize(2)
            .extracting(r -> r.getNumber()).doesNotHaveDuplicates();

        relay.relay();
        assertThat(outbox.findAll()).anyMatch(e -> e.getPayload().contains(Topics.MATRICULE_ASSIGNED) && e.getPublishedAt() != null);

        // Idempotence : revalider ne crée pas de reçu supplémentaire
        facade.treasurerValidate(init.payments().get(1).getId(), cityTreasurer, true);
        assertThat(receipts.findByMemberIdOrderByIssuedAtDesc(member.getId())).hasSize(2);
        Thread.sleep(Duration.ofMillis(10).toMillis());
    }
}
