package ma.asebem.social.infrastructure;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;
import ma.asebem.social.domain.ChannelType;
import ma.asebem.social.domain.StoryPolicy;

/** Entités du réseau social. Les contenus ont une suppression douce (deleted_at). */
public final class Entities {
    private Entities() {}

    @Entity(name = "ChannelEntity") @Table(name = "channel")
    public static class ChannelEntity {
        @Id public UUID id = UUID.randomUUID();
        @Enumerated(EnumType.STRING) @Column(nullable = false) public ChannelType type;
        @Column(nullable = false) public String name;
        @Column(nullable = false, unique = true) public String slug;
        public String description;
        @Column(name = "section_id") public String sectionId;
        @Column(name = "read_only") public boolean readOnly;
        @Column(name = "slow_mode_seconds") public int slowModeSeconds;
        public boolean pinned;
    }

    /** Rôle dans un canal : admin, moderator, member, follower (lecture seule). */
    @Entity(name = "ChannelMembershipEntity") @Table(name = "channel_membership", uniqueConstraints = @UniqueConstraint(columnNames = {"channel_id", "user_id"}))
    public static class ChannelMembershipEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "channel_id", nullable = false) public UUID channelId;
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(nullable = false) public String role;
        @Column(name = "last_read_at") public Instant lastReadAt;
        @Column(name = "last_sent_at") public Instant lastSentAt;
    }

    @Entity(name = "MessageEntity") @Table(name = "message")
    public static class MessageEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "channel_id") public UUID channelId;
        @Column(name = "conversation_id") public UUID conversationId;
        @Column(name = "author_id", nullable = false) public UUID authorId;
        @Column(name = "author_name", nullable = false) public String authorName;
        @Column(name = "author_matricule", nullable = false) public String authorMatricule;
        @Column(name = "author_city") public String authorCity;
        @Column(name = "author_official") public boolean authorOfficial;
        @Column(columnDefinition = "text") public String body;
        @Column(nullable = false) public String kind = "text";
        @Column(name = "poll_json", columnDefinition = "text") public String pollJson;
        @Column(name = "reply_to_id") public UUID replyToId;
        @Column(name = "is_pinned") public boolean pinned;
        @Column(name = "hidden_by_moderation") public boolean hidden;
        @Column(name = "needs_review") public boolean needsReview;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
        @Column(name = "edited_at") public Instant editedAt;
        @Column(name = "deleted_at") public Instant deletedAt;
    }

    @Entity(name = "ReactionEntity") @Table(name = "reaction", uniqueConstraints = @UniqueConstraint(columnNames = {"message_id", "user_id", "emoji"}))
    public static class ReactionEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "message_id", nullable = false) public UUID messageId;
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(nullable = false) public String emoji;
    }

    @Entity(name = "PollVoteEntity") @Table(name = "poll_vote", uniqueConstraints = @UniqueConstraint(columnNames = {"message_id", "user_id"}))
    public static class PollVoteEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "message_id", nullable = false) public UUID messageId;
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(name = "option_index", nullable = false) public int optionIndex;
    }

    @Entity(name = "ConversationEntity") @Table(name = "conversation")
    public static class ConversationEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(nullable = false) public String kind;
        public String title;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    }

    @Entity(name = "ParticipantEntity") @Table(name = "conversation_participant", uniqueConstraints = @UniqueConstraint(columnNames = {"conversation_id", "user_id"}))
    public static class ParticipantEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "conversation_id", nullable = false) public UUID conversationId;
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(name = "display_name") public String displayName;
        @Column(name = "last_read_at") public Instant lastReadAt;
    }

    @Entity(name = "ContactRequestEntity") @Table(name = "contact_request", uniqueConstraints = @UniqueConstraint(columnNames = {"from_id", "to_id"}))
    public static class ContactRequestEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "from_id", nullable = false) public UUID fromId;
        @Column(name = "to_id", nullable = false) public UUID toId;
        @Column(name = "from_name") public String fromName;
        @Column(name = "from_matricule") public String fromMatricule;
        @Column(name = "to_name") public String toName;
        @Column(name = "to_matricule") public String toMatricule;
        @Column(nullable = false) public String status = "pending";
        @Column(nullable = false) public String source;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    }

    @Entity(name = "ContactEntity") @Table(name = "contact", uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "contact_id"}))
    public static class ContactEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(name = "contact_id", nullable = false) public UUID contactId;
        @Column(name = "contact_name") public String contactName;
        @Column(name = "contact_matricule") public String contactMatricule;
    }

    @Entity(name = "BlockEntity") @Table(name = "block", uniqueConstraints = @UniqueConstraint(columnNames = {"blocker_id", "blocked_id"}))
    public static class BlockEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "blocker_id", nullable = false) public UUID blockerId;
        @Column(name = "blocked_id", nullable = false) public UUID blockedId;
    }

    @Entity(name = "PostEntity") @Table(name = "post")
    public static class PostEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "author_id", nullable = false) public UUID authorId;
        @Column(name = "author_name", nullable = false) public String authorName;
        @Column(name = "author_city") public String authorCity;
        @Column(name = "section_id") public String sectionId;
        @Column(columnDefinition = "text", nullable = false) public String body;
        @Column(nullable = false) public String scope = "all";
        @Column(name = "is_official") public boolean official;
        @Column(name = "is_pinned") public boolean pinned;
        public String hashtags = "";
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
        @Column(name = "deleted_at") public Instant deletedAt;
    }

    @Entity(name = "LikeEntity") @Table(name = "post_like", uniqueConstraints = @UniqueConstraint(columnNames = {"post_id", "user_id"}))
    public static class LikeEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "post_id", nullable = false) public UUID postId;
        @Column(name = "user_id", nullable = false) public UUID userId;
    }

    @Entity(name = "CommentEntity") @Table(name = "comment")
    public static class CommentEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "post_id", nullable = false) public UUID postId;
        @Column(name = "parent_id") public UUID parentId;
        @Column(name = "author_id", nullable = false) public UUID authorId;
        @Column(name = "author_name", nullable = false) public String authorName;
        @Column(columnDefinition = "text", nullable = false) public String body;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
        @Column(name = "deleted_at") public Instant deletedAt;
    }

    @Entity(name = "StoryEntity") @Table(name = "story")
    public static class StoryEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "author_id", nullable = false) public UUID authorId;
        @Column(name = "author_name", nullable = false) public String authorName;
        @Column(name = "author_matricule") public String authorMatricule;
        @Column(name = "author_section_id") public String authorSectionId;
        @Column(nullable = false) public String kind;
        @Column(name = "media_url") public String mediaUrl;
        public String text;
        public String background;
        @Enumerated(EnumType.STRING) @Column(nullable = false) public StoryPolicy.Visibility visibility;
        @Column(name = "is_official") public boolean official;
        @Column(name = "cta_label") public String ctaLabel;
        @Column(name = "cta_link") public String ctaLink;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
        @Column(name = "expires_at", nullable = false) public Instant expiresAt;
    }

    @Entity(name = "StoryViewEntity") @Table(name = "story_view", uniqueConstraints = @UniqueConstraint(columnNames = {"story_id", "user_id"}))
    public static class StoryViewEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "story_id", nullable = false) public UUID storyId;
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(name = "viewer_name") public String viewerName;
        @Column(name = "viewed_at", nullable = false) public Instant viewedAt = Instant.now();
    }

    /** Copie locale des sanctions actives (alimentée par Kafka), pour décider sans appel réseau. */
    @Entity(name = "ActiveSanctionEntity") @Table(name = "active_sanction")
    public static class ActiveSanctionEntity {
        @Id @Column(name = "user_id") public UUID userId;
        public int level;
        @Column(name = "ends_at") public Instant endsAt;
        public String reason;
    }
}
