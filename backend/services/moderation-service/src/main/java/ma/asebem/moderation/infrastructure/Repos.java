package ma.asebem.moderation.infrastructure;

import java.util.List;
import java.util.UUID;
import ma.asebem.moderation.infrastructure.Entities.*;
import org.springframework.data.jpa.repository.JpaRepository;

public final class Repos {
    private Repos() {}

    public interface BannedTermRepository extends JpaRepository<BannedTermEntity, UUID> {}

    public interface ReportRepository extends JpaRepository<ReportEntity, UUID> {
        long countByTargetId(UUID targetId);
        boolean existsByTargetIdAndReporterId(UUID targetId, UUID reporterId);
        List<ReportEntity> findByStatusInOrderBySeverityDescCreatedAtAsc(List<String> statuses);
        List<ReportEntity> findByTargetId(UUID targetId);
    }

    public interface ActionRepository extends JpaRepository<ActionEntity, UUID> {
        List<ActionEntity> findByTargetUserIdOrderByCreatedAtDesc(UUID userId);
    }
}
