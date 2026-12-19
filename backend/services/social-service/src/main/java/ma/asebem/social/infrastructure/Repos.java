package ma.asebem.social.infrastructure;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.asebem.social.infrastructure.Entities.*;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;

public final class Repos {
    private Repos() {}

    public interface ChannelRepository extends JpaRepository<ChannelEntity, UUID> {
        Optional<ChannelEntity> findBySlug(String slug);
    }

    public interface ChannelMembershipRepository extends JpaRepository<ChannelMembershipEntity, UUID> {
        Optional<ChannelMembershipEntity> findByChannelIdAndUserId(UUID channelId, UUID userId);
        List<ChannelMembershipEntity> findByUserId(UUID userId);
        long countByChannelId(UUID channelId);
    }

    public interface MessageRepository extends JpaRepository<MessageEntity, UUID> {
        List<MessageEntity> findByChannelIdOrderByCreatedAtDesc(UUID channelId, Pageable page);
        List<MessageEntity> findByChannelIdAndCreatedAtBeforeOrderByCreatedAtDesc(UUID channelId, Instant before, Pageable page);
        List<MessageEntity> findByConversationIdOrderByCreatedAtDesc(UUID conversationId, Pageable page);
        List<MessageEntity> findByConversationIdAndCreatedAtBeforeOrderByCreatedAtDesc(UUID conversationId, Instant before, Pageable page);

        default List<MessageEntity> channelPage(UUID channelId, Instant before, Pageable page) {
            return before == null ? findByChannelIdOrderByCreatedAtDesc(channelId, page) : findByChannelIdAndCreatedAtBeforeOrderByCreatedAtDesc(channelId, before, page);
        }

        default List<MessageEntity> conversationPage(UUID conversationId, Instant before, Pageable page) {
            return before == null ? findByConversationIdOrderByCreatedAtDesc(conversationId, page) : findByConversationIdAndCreatedAtBeforeOrderByCreatedAtDesc(conversationId, before, page);
        }
        long countByChannelIdAndCreatedAtAfterAndAuthorIdNot(UUID channelId, Instant after, UUID authorId);
        long countByChannelIdAndPinnedTrue(UUID channelId);
        Optional<MessageEntity> findFirstByConversationIdOrderByCreatedAtDesc(UUID conversationId);
        long countByConversationIdAndCreatedAtAfterAndAuthorIdNot(UUID conversationId, Instant after, UUID authorId);
    }

    public interface ReactionRepository extends JpaRepository<ReactionEntity, UUID> {
        List<ReactionEntity> findByMessageIdIn(Collection<UUID> ids);
        Optional<ReactionEntity> findByMessageIdAndUserIdAndEmoji(UUID messageId, UUID userId, String emoji);
    }

    public interface PollVoteRepository extends JpaRepository<PollVoteEntity, UUID> {
        List<PollVoteEntity> findByMessageId(UUID messageId);
        Optional<PollVoteEntity> findByMessageIdAndUserId(UUID messageId, UUID userId);
    }

    public interface ConversationRepository extends JpaRepository<ConversationEntity, UUID> {}

    public interface ParticipantRepository extends JpaRepository<ParticipantEntity, UUID> {
        List<ParticipantEntity> findByUserId(UUID userId);
        List<ParticipantEntity> findByConversationId(UUID conversationId);
        Optional<ParticipantEntity> findByConversationIdAndUserId(UUID conversationId, UUID userId);
    }

    public interface ContactRequestRepository extends JpaRepository<ContactRequestEntity, UUID> {
        List<ContactRequestEntity> findByToIdAndStatus(UUID toId, String status);
        List<ContactRequestEntity> findByFromIdOrderByCreatedAtDesc(UUID fromId);
        Optional<ContactRequestEntity> findByFromIdAndToId(UUID fromId, UUID toId);
        long countByFromIdAndCreatedAtAfter(UUID fromId, Instant after);
    }

    public interface ContactRepository extends JpaRepository<ContactEntity, UUID> {
        List<ContactEntity> findByUserId(UUID userId);
        boolean existsByUserIdAndContactId(UUID userId, UUID contactId);
        @Modifying @Query("delete from ContactEntity c where (c.userId = ?1 and c.contactId = ?2) or (c.userId = ?2 and c.contactId = ?1)")
        void deletePair(UUID a, UUID b);
    }

    public interface BlockRepository extends JpaRepository<BlockEntity, UUID> {
        @Query("select count(b) > 0 from BlockEntity b where (b.blockerId = ?1 and b.blockedId = ?2) or (b.blockerId = ?2 and b.blockedId = ?1)")
        boolean blockedEitherWay(UUID a, UUID b);
        Optional<BlockEntity> findByBlockerIdAndBlockedId(UUID blocker, UUID blocked);
    }

    public interface PostRepository extends JpaRepository<PostEntity, UUID> {
        @Query("select p from PostEntity p where p.deletedAt is null order by p.official desc, p.pinned desc, p.createdAt desc")
        List<PostEntity> feed(Pageable page);
    }

    public interface LikeRepository extends JpaRepository<LikeEntity, UUID> {
        long countByPostId(UUID postId);
        Optional<LikeEntity> findByPostIdAndUserId(UUID postId, UUID userId);
    }

    public interface CommentRepository extends JpaRepository<CommentEntity, UUID> {
        List<CommentEntity> findByPostIdAndDeletedAtIsNullOrderByCreatedAtAsc(UUID postId);
        long countByPostIdAndDeletedAtIsNull(UUID postId);
    }

    public interface StoryRepository extends JpaRepository<StoryEntity, UUID> {
        List<StoryEntity> findByExpiresAtAfterOrderByCreatedAtAsc(Instant now);
        long deleteByExpiresAtBefore(Instant now);
    }

    public interface StoryViewRepository extends JpaRepository<StoryViewEntity, UUID> {
        boolean existsByStoryIdAndUserId(UUID storyId, UUID userId);
        List<StoryViewEntity> findByStoryId(UUID storyId);
        long countByStoryId(UUID storyId);
    }

    public interface ActiveSanctionRepository extends JpaRepository<ActiveSanctionEntity, UUID> {}
}
