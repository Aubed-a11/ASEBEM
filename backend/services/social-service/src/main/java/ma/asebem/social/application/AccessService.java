package ma.asebem.social.application;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.domain.MemberStatus;
import ma.asebem.social.domain.ChannelType;
import ma.asebem.social.infrastructure.Clients.MemberClient;
import ma.asebem.social.infrastructure.Entities.ChannelEntity;
import ma.asebem.social.infrastructure.Repos.*;
import org.springframework.stereotype.Service;

/**
 * Droits d'accès du réseau social. Le statut du membre est obtenu en synchrone auprès du
 * service membres (OpenFeign) puis mis en cache 60 s ; le cache est invalidé de façon
 * asynchrone par l'événement Kafka MemberStatusChanged (patron Cache Aside).
 */
@Service
public class AccessService {
    private static final Duration TTL = Duration.ofSeconds(60);

    public record Profile(UUID userId, String matricule, MemberStatus status, String sectionId, String fullName, String city, Instant fetchedAt) {}

    private final Map<UUID, Profile> cache = new ConcurrentHashMap<>();
    private final MemberClient members;
    private final ChannelRepository channels;
    private final ChannelMembershipRepository memberships;
    private final ParticipantRepository participants;
    private final ActiveSanctionRepository sanctions;

    public AccessService(MemberClient members, ChannelRepository channels, ChannelMembershipRepository memberships,
                         ParticipantRepository participants, ActiveSanctionRepository sanctions) {
        this.members = members;
        this.channels = channels;
        this.memberships = memberships;
        this.participants = participants;
        this.sanctions = sanctions;
    }

    public Profile profile(UUID userId) {
        Profile p = cache.get(userId);
        if (p != null && p.fetchedAt().plus(TTL).isAfter(Instant.now())) return p;
        var s = members.status(userId);
        Profile fresh = new Profile(userId, s.matricule() == null ? "" : s.matricule(), MemberStatus.valueOf(s.status()), s.sectionId(), s.fullName(), s.city(), Instant.now());
        cache.put(userId, fresh);
        return fresh;
    }

    public void invalidate(UUID userId) {
        cache.remove(userId);
    }

    public boolean sanctioned(UUID userId) {
        return sanctions.findById(userId).map(s -> s.level >= 2 && (s.endsAt == null || s.endsAt.isAfter(Instant.now()))).orElse(false);
    }

    public boolean canReadChannel(UUID userId, UUID channelId) {
        ChannelEntity c = channels.findById(channelId).orElse(null);
        if (c == null) return false;
        if (c.type == ChannelType.BUREAU) return memberships.findByChannelIdAndUserId(channelId, userId).isPresent();
        return profile(userId).status().canReadMembers();
    }

    public void requireRead(UUID userId) {
        if (!profile(userId).status().canReadMembers()) throw BusinessException.forbidden("forbidden", "Renouvelez votre cotisation pour lire la communauté.");
    }

    public boolean isParticipant(UUID userId, UUID conversationId) {
        return participants.findByConversationIdAndUserId(conversationId, userId).isPresent();
    }

    public Map<String, Object> author(UUID userId) {
        Profile p = profile(userId);
        return Map.of("id", userId.toString(), "fullName", p.fullName(), "matricule", p.matricule(), "city", p.city() == null ? "" : p.city());
    }
}
