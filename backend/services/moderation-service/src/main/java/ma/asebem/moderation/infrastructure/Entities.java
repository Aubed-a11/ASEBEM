package ma.asebem.moderation.infrastructure;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

public final class Entities {
    private Entities() {}

    @Entity(name = "BannedTermEntity") @Table(name = "banned_term")
    public static class BannedTermEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(nullable = false, unique = true) public String term;
        @Column(nullable = false) public String language;
        @Column(nullable = false) public String action;
    }

    @Entity(name = "ReportEntity") @Table(name = "report", uniqueConstraints = @UniqueConstraint(columnNames = {"target_id", "reporter_id"}))
    public static class ReportEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "target_type", nullable = false) public String targetType;
        @Column(name = "target_id", nullable = false) public UUID targetId;
        @Column(name = "reporter_id", nullable = false) public UUID reporterId;
        @Column(name = "author_id") public UUID authorId;
        @Column(name = "section_id") public String sectionId;
        @Column(nullable = false) public String reason;
        @Column(columnDefinition = "text") public String comment;
        @Column(columnDefinition = "text") public String excerpt;
        @Column(nullable = false) public String status = "open";
        public int severity;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    }

    /** Journal des décisions (motif obligatoire), conservé et exportable. */
    @Entity(name = "ActionEntity") @Table(name = "moderation_action")
    public static class ActionEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "report_id") public UUID reportId;
        @Column(name = "target_id") public UUID targetId;
        @Column(name = "target_user_id") public UUID targetUserId;
        @Column(name = "moderator_id", nullable = false) public UUID moderatorId;
        @Column(nullable = false) public String action;
        @Column(nullable = false, columnDefinition = "text") public String reason;
        public Integer level;
        @Column(name = "ends_at") public Instant endsAt;
        @Column(name = "appeal_status") public String appealStatus;
        @Column(name = "appeal_text", columnDefinition = "text") public String appealText;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    }
}
