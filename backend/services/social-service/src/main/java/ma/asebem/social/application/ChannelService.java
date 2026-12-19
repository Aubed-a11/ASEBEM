package ma.asebem.social.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.Instant;
import java.util.*;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.social.domain.ChannelType;
import ma.asebem.social.domain.ContactPolicy;
import ma.asebem.social.domain.MessageRules;
import ma.asebem.social.domain.WritePolicy;
import ma.asebem.social.infrastructure.Entities.*;
import ma.asebem.social.infrastructure.Repos.*;
import ma.asebem.social.realtime.RealtimeHub;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/** Canaux et messages privés (§8.1, §8.3). */
@Service
public class ChannelService {
    private final ChannelRepository channels;
    private final ChannelMembershipRepository memberships;
    private final MessageRepository messages;
    private final ReactionRepository reactions;
    private final PollVoteRepository votes;
    private final ConversationRepository conversations;
    private final ParticipantRepository participants;
    private final ContactRepository contacts;
    private final BlockRepository blocks;
    private final AccessService access;
    private final MessageSender sender;
    private final MessageView view;
    private final RealtimeHub hub;
    private final ObjectMapper mapper;

    public ChannelService(ChannelRepository channels, ChannelMembershipRepository memberships, MessageRepository messages, ReactionRepository reactions,
                          PollVoteRepository votes, ConversationRepository conversations, ParticipantRepository participants, ContactRepository contacts,
                          BlockRepository blocks, AccessService access, MessageSender sender, MessageView view, RealtimeHub hub, ObjectMapper mapper) {
        this.channels = channels;
        this.memberships = memberships;
        this.messages = messages;
        this.reactions = reactions;
        this.votes = votes;
        this.conversations = conversations;
        this.participants = participants;
        this.contacts = contacts;
        this.blocks = blocks;
        this.access = access;
        this.sender = sender;
        this.view = view;
        this.hub = hub;
        this.mapper = mapper;
    }

    // --- Canaux ----------------------------------------------------------------------

    private String roleIn(ChannelEntity c, UUID userId, String sectionId) {
        Optional<ChannelMembershipEntity> m = memberships.findByChannelIdAndUserId(c.id, userId);
        if (m.isPresent()) return m.get().role;
        // Appartenance automatique : #général, #annonces, canal de sa ville (changement de ville = changement de canal)
        if (c.type == ChannelType.GENERAL || c.type == ChannelType.ANNOUNCEMENTS) return "member";
        if (c.type == ChannelType.CITY && c.sectionId.equals(sectionId)) return "member";
        return null;
    }

    public List<Map<String, Object>> list(UUID userId) {
        var p = access.profile(userId);
        List<Map<String, Object>> out = new ArrayList<>();
        for (ChannelEntity c : channels.findAll()) {
            String role = roleIn(c, userId, p.sectionId());
            if (c.type == ChannelType.BUREAU && role == null) continue;
            Instant lastRead = memberships.findByChannelIdAndUserId(c.id, userId).map(m -> m.lastReadAt).orElse(Instant.EPOCH);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", c.id);
            m.put("type", c.type.name().toLowerCase());
            m.put("name", c.name);
            m.put("slug", c.slug);
            m.put("description", c.description);
            m.put("sectionId", c.sectionId);
            m.put("isReadOnly", c.readOnly);
            m.put("slowModeSeconds", c.slowModeSeconds);
            m.put("pinned", c.pinned);
            m.put("myRole", "follower".equals(role) ? null : role);
            m.put("followed", role != null);
            m.put("memberCount", memberships.countByChannelId(c.id));
            m.put("onlineCount", hub.online("channel." + c.id));
            m.put("unreadCount", messages.countByChannelIdAndCreatedAtAfterAndAuthorIdNot(c.id, lastRead == null ? Instant.EPOCH : lastRead, userId));
            out.add(m);
        }
        return out;
    }

    public List<Map<String, Object>> page(UUID userId, UUID channelId, Instant before) {
        if (!access.canReadChannel(userId, channelId)) throw BusinessException.forbidden("forbidden", "Renouvelez votre cotisation pour lire la communauté.");
        return view.render(messages.channelPage(channelId, before, PageRequest.of(0, 30)), userId);
    }

    @Transactional
    public Map<String, Object> post(UUID userId, UUID channelId, String body, UUID replyTo, Map<String, Object> poll) {
        ChannelEntity c = channels.findById(channelId).orElseThrow(() -> BusinessException.notFound("Canal introuvable."));
        var p = access.profile(userId);
        String role = roleIn(c, userId, p.sectionId());
        boolean admin = "admin".equals(role) || "moderator".equals(role);
        WritePolicy.check(new WritePolicy.ChannelView(c.type, c.sectionId == null ? "" : c.sectionId, c.readOnly, admin, role != null && !"follower".equals(role)),
                new WritePolicy.Context(p.status(), rolesOf(userId), p.sectionId(), access.sanctioned(userId)))
            .ifPresent(d -> { throw BusinessException.forbidden(d.name().toLowerCase(), d.message); });

        ChannelMembershipEntity cm = ensureMembership(c, userId, role);
        long wait = MessageRules.slowModeWait(c.slowModeSeconds, cm.lastSentAt, Instant.now(), admin);
        if (wait > 0) throw BusinessException.tooMany("slow_mode", "Mode lent : patientez " + wait + " s.", (int) wait);

        String pollJson = null;
        if (poll != null) {
            @SuppressWarnings("unchecked") List<String> options = (List<String>) poll.getOrDefault("options", List.of());
            MessageRules.validatePoll((String) poll.get("question"), options).ifPresent(e -> { throw BusinessException.badRequest("invalid_poll", e); });
            pollJson = write(poll);
        }
        MessageRules.validateMessage(body, 0, poll != null, admin).ifPresent(e -> { throw BusinessException.badRequest("invalid_message", e); });

        MessageEntity m = sender.send(new MessageSender.Outgoing(userId, channelId, null, body, replyTo, pollJson, poll != null ? "poll" : "text"));
        cm.lastSentAt = Instant.now();
        cm.lastReadAt = Instant.now();
        afterCommit(() -> hub.publish("channel." + channelId, "message.new", view.render(m, null)));
        return view.render(m, userId);
    }

    @Transactional
    public Map<String, Object> edit(UUID userId, UUID messageId, String body) {
        MessageEntity m = messages.findById(messageId).orElseThrow(() -> BusinessException.notFound("Message introuvable."));
        if (m.deletedAt != null || !MessageRules.canEdit(m.authorId.toString(), userId.toString(), m.createdAt, Instant.now())) {
            throw BusinessException.forbidden("edit_window", "Un message ne peut être modifié que pendant 15 minutes.");
        }
        MessageRules.validateMessage(body, 0, false, false).ifPresent(e -> { throw BusinessException.badRequest("invalid_message", e); });
        m.body = body;
        m.editedAt = Instant.now();
        broadcast(m, "message.updated");
        return view.render(m, userId);
    }

    @Transactional
    public void delete(UUID userId, UUID messageId) {
        MessageEntity m = messages.findById(messageId).orElseThrow(() -> BusinessException.notFound("Message introuvable."));
        boolean channelAdmin = m.channelId != null && memberships.findByChannelIdAndUserId(m.channelId, userId).map(x -> "admin".equals(x.role) || "moderator".equals(x.role)).orElse(false);
        if (!m.authorId.equals(userId) && !channelAdmin) throw BusinessException.forbidden("forbidden", "Vous ne pouvez pas supprimer ce message.");
        m.deletedAt = Instant.now(); // suppression douce, conservée pour la modération
        broadcast(m, "message.deleted");
    }

    @Transactional
    public Map<String, Object> react(UUID userId, UUID messageId, String emoji) {
        if (!MessageRules.REACTIONS.contains(emoji)) throw BusinessException.badRequest("invalid_emoji", "Réaction non autorisée.");
        MessageEntity m = messages.findById(messageId).orElseThrow(() -> BusinessException.notFound("Message introuvable."));
        reactions.findByMessageIdAndUserIdAndEmoji(messageId, userId, emoji).ifPresentOrElse(reactions::delete, () -> {
            ReactionEntity r = new ReactionEntity();
            r.messageId = messageId;
            r.userId = userId;
            r.emoji = emoji;
            reactions.save(r);
        });
        broadcast(m, "reaction.updated");
        return view.render(m, userId);
    }

    @Transactional
    public Map<String, Object> pin(UUID userId, UUID messageId, boolean pinned) {
        MessageEntity m = messages.findById(messageId).orElseThrow(() -> BusinessException.notFound("Message introuvable."));
        boolean admin = m.channelId != null && memberships.findByChannelIdAndUserId(m.channelId, userId).map(x -> "admin".equals(x.role)).orElse(false);
        if (!admin) throw BusinessException.forbidden("forbidden", "Réservé aux administrateurs du canal.");
        if (pinned && messages.countByChannelIdAndPinnedTrue(m.channelId) >= MessageRules.MAX_PINNED) throw BusinessException.badRequest("pin_limit", "5 éléments épinglés maximum.");
        m.pinned = pinned;
        broadcast(m, "message.updated");
        return view.render(m, userId);
    }

    @Transactional
    public Map<String, Object> vote(UUID userId, UUID messageId, int optionIndex) {
        MessageEntity m = messages.findById(messageId).filter(x -> x.pollJson != null).orElseThrow(() -> BusinessException.notFound("Sondage introuvable."));
        PollVoteEntity v = votes.findByMessageIdAndUserId(messageId, userId).orElseGet(PollVoteEntity::new);
        v.messageId = messageId;
        v.userId = userId;
        v.optionIndex = optionIndex;
        votes.save(v);
        broadcast(m, "poll.updated");
        return view.render(m, userId);
    }

    @Transactional
    public void markRead(UUID userId, UUID channelId) {
        ChannelEntity c = channels.findById(channelId).orElseThrow(() -> BusinessException.notFound("Canal introuvable."));
        ChannelMembershipEntity cm = ensureMembership(c, userId, roleIn(c, userId, access.profile(userId).sectionId()));
        cm.lastReadAt = Instant.now();
    }

    @Transactional
    public void follow(UUID userId, UUID channelId, boolean follow) {
        ChannelEntity c = channels.findById(channelId).orElseThrow(() -> BusinessException.notFound("Canal introuvable."));
        Optional<ChannelMembershipEntity> m = memberships.findByChannelIdAndUserId(channelId, userId);
        if (follow && m.isEmpty()) {
            ChannelMembershipEntity e = new ChannelMembershipEntity();
            e.channelId = channelId;
            e.userId = userId;
            e.role = c.type == ChannelType.CLUB ? "member" : "follower";
            memberships.save(e);
        } else if (!follow) {
            m.filter(x -> !"admin".equals(x.role)).ifPresent(memberships::delete);
        }
    }

    // --- Messages privés -----------------------------------------------------------------

    public List<Map<String, Object>> conversations(UUID userId) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (ParticipantEntity mine : participants.findByUserId(userId)) {
            ConversationEntity c = conversations.findById(mine.conversationId).orElseThrow();
            List<ParticipantEntity> others = participants.findByConversationId(c.id).stream().filter(x -> !x.userId.equals(userId)).toList();
            var last = messages.findFirstByConversationIdOrderByCreatedAtDesc(c.id);
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", c.id);
            m.put("kind", c.kind);
            m.put("title", "direct".equals(c.kind) && !others.isEmpty() ? others.get(0).displayName : c.title);
            m.put("participants", others.stream().map(o -> Map.of("id", o.userId, "fullName", o.displayName == null ? "" : o.displayName)).toList());
            m.put("lastMessage", last.map(x -> view.render(x, userId)).orElse(null));
            m.put("unreadCount", messages.countByConversationIdAndCreatedAtAfterAndAuthorIdNot(c.id, mine.lastReadAt == null ? Instant.EPOCH : mine.lastReadAt, userId));
            out.add(m);
        }
        return out;
    }

    @Transactional
    public List<Map<String, Object>> conversationPage(UUID userId, UUID conversationId, Instant before) {
        ParticipantEntity me = participants.findByConversationIdAndUserId(conversationId, userId).orElseThrow(() -> BusinessException.notFound("Conversation introuvable."));
        me.lastReadAt = Instant.now();
        return view.render(messages.conversationPage(conversationId, before, PageRequest.of(0, 30)), userId);
    }

    @Transactional
    public Map<String, Object> sendDirect(UUID userId, UUID conversationId, String body) {
        ConversationEntity c = conversations.findById(conversationId).orElseThrow(() -> BusinessException.notFound("Conversation introuvable."));
        if (participants.findByConversationIdAndUserId(conversationId, userId).isEmpty()) throw BusinessException.notFound("Conversation introuvable.");
        if (access.sanctioned(userId)) throw BusinessException.forbidden("sanctioned", WritePolicy.Denial.SANCTIONED.message);
        var p = access.profile(userId);
        if ("direct".equals(c.kind)) {
            UUID other = participants.findByConversationId(conversationId).stream().map(x -> x.userId).filter(id -> !id.equals(userId)).findFirst().orElseThrow();
            if (!ContactPolicy.canSendDirect(contacts.existsByUserIdAndContactId(userId, other), blocks.blockedEitherWay(userId, other), p.status())) {
                throw BusinessException.forbidden("dm_forbidden", p.status().canWriteDirect() ? "Vous ne pouvez écrire qu’à vos contacts." : "Renouvelez votre cotisation pour écrire en privé.");
            }
        } else if (!p.status().canWriteDirect()) {
            throw BusinessException.forbidden("dm_forbidden", "Renouvelez votre cotisation pour écrire en privé.");
        }
        MessageRules.validateMessage(body, 0, false, false).ifPresent(e -> { throw BusinessException.badRequest("invalid_message", e); });
        MessageEntity m = sender.send(new MessageSender.Outgoing(userId, null, conversationId, body, null, null, "text"));
        afterCommit(() -> {
            hub.publish("conversation." + conversationId, "message.new", view.render(m, null));
            participants.findByConversationId(conversationId).stream().filter(x -> !x.userId.equals(userId))
                .forEach(x -> hub.toUser(x.userId, "notification.new", Map.of("id", UUID.randomUUID(), "type", "message", "title", p.fullName(), "body", body.substring(0, Math.min(80, body.length())), "createdAt", Instant.now(), "read", false)));
        });
        return view.render(m, userId);
    }

    @Transactional
    public UUID openDirect(UUID userId, UUID otherId) {
        var p = access.profile(userId);
        if (!ContactPolicy.canSendDirect(contacts.existsByUserIdAndContactId(userId, otherId), blocks.blockedEitherWay(userId, otherId), p.status())) {
            throw BusinessException.forbidden("dm_forbidden", "Ajoutez d’abord ce membre en contact.");
        }
        for (ParticipantEntity mine : participants.findByUserId(userId)) {
            ConversationEntity c = conversations.findById(mine.conversationId).orElseThrow();
            if ("direct".equals(c.kind) && participants.findByConversationIdAndUserId(c.id, otherId).isPresent()) return c.id;
        }
        ConversationEntity c = new ConversationEntity();
        c.kind = "direct";
        conversations.save(c);
        addParticipant(c.id, userId, p.fullName());
        addParticipant(c.id, otherId, access.profile(otherId).fullName());
        return c.id;
    }

    @Transactional
    public UUID createGroup(UUID userId, String title, List<UUID> others) {
        if (others.size() < 2 || others.size() + 1 > ContactPolicy.GROUP_MAX) throw BusinessException.badRequest("invalid_group", "De 2 à " + (ContactPolicy.GROUP_MAX - 1) + " contacts.");
        if (others.stream().anyMatch(o -> !contacts.existsByUserIdAndContactId(userId, o))) throw BusinessException.badRequest("invalid_group", "Un groupe se crée uniquement entre vos contacts.");
        ConversationEntity c = new ConversationEntity();
        c.kind = "group";
        c.title = title == null || title.isBlank() ? "Groupe" : title.trim();
        conversations.save(c);
        addParticipant(c.id, userId, access.profile(userId).fullName());
        others.forEach(o -> addParticipant(c.id, o, access.profile(o).fullName()));
        return c.id;
    }

    // --- Aides ------------------------------------------------------------------------------

    private void addParticipant(UUID conversationId, UUID userId, String name) {
        ParticipantEntity p = new ParticipantEntity();
        p.conversationId = conversationId;
        p.userId = userId;
        p.displayName = name;
        participants.save(p);
    }

    private ChannelMembershipEntity ensureMembership(ChannelEntity c, UUID userId, String role) {
        return memberships.findByChannelIdAndUserId(c.id, userId).orElseGet(() -> {
            ChannelMembershipEntity e = new ChannelMembershipEntity();
            e.channelId = c.id;
            e.userId = userId;
            e.role = role == null ? "follower" : role;
            return memberships.save(e);
        });
    }

    private Set<String> rolesOf(UUID userId) {
        var attrs = org.springframework.web.context.request.RequestContextHolder.getRequestAttributes();
        if (attrs instanceof org.springframework.web.context.request.ServletRequestAttributes s
            && s.getRequest().getAttribute(ma.asebem.common.security.JwtAuthFilter.ATTR) instanceof ma.asebem.common.security.CurrentUser cu
            && cu.id().equals(userId)) {
            return cu.roles();
        }
        return Set.of("member");
    }

    private void broadcast(MessageEntity m, String type) {
        String group = m.channelId != null ? "channel." + m.channelId : "conversation." + m.conversationId;
        afterCommit(() -> hub.publish(group, type, view.render(m, null)));
    }

    private static void afterCommit(Runnable r) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override public void afterCommit() { r.run(); }
            });
        } else {
            r.run();
        }
    }

    private String write(Object o) {
        try {
            return mapper.writeValueAsString(o);
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
