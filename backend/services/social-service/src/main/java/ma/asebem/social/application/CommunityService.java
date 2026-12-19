package ma.asebem.social.application;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.domain.Matricule;
import ma.asebem.common.domain.MemberStatus;
import ma.asebem.common.event.DomainEvent;
import ma.asebem.common.event.Topics;
import ma.asebem.common.outbox.EventPublisher;
import ma.asebem.social.domain.ContactPolicy;
import ma.asebem.social.domain.MessageRules;
import ma.asebem.social.domain.StoryPolicy;
import ma.asebem.social.infrastructure.Clients.CheckRequest;
import ma.asebem.social.infrastructure.Clients.MemberClient;
import ma.asebem.social.infrastructure.Clients.ModerationClient;
import ma.asebem.social.infrastructure.Entities.*;
import ma.asebem.social.infrastructure.Repos.*;
import ma.asebem.social.realtime.RealtimeHub;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Contacts (R8), fil d'actu (§8.2) et stories (§8.4). */
@Service
public class CommunityService {
    private final ContactRequestRepository requests;
    private final ContactRepository contacts;
    private final BlockRepository blocks;
    private final PostRepository posts;
    private final LikeRepository likes;
    private final CommentRepository comments;
    private final StoryRepository stories;
    private final StoryViewRepository views;
    private final AccessService access;
    private final MemberClient members;
    private final ModerationClient moderation;
    private final EventPublisher events;
    private final RealtimeHub hub;

    public CommunityService(ContactRequestRepository requests, ContactRepository contacts, BlockRepository blocks, PostRepository posts, LikeRepository likes,
                            CommentRepository comments, StoryRepository stories, StoryViewRepository views, AccessService access, MemberClient members,
                            ModerationClient moderation, EventPublisher events, RealtimeHub hub) {
        this.requests = requests;
        this.contacts = contacts;
        this.blocks = blocks;
        this.posts = posts;
        this.likes = likes;
        this.comments = comments;
        this.stories = stories;
        this.views = views;
        this.access = access;
        this.members = members;
        this.moderation = moderation;
        this.events = events;
        this.hub = hub;
    }

    // --- Contacts -------------------------------------------------------------------------

    @Transactional
    public ContactRequestEntity request(UUID userId, String matricule, String source) {
        var target = members.byMatricule(Matricule.parse(matricule).value());
        var me = access.profile(userId);
        var graph = new ContactPolicy.Graph(
            contacts.existsByUserIdAndContactId(userId, target.userId()),
            blocks.blockedEitherWay(userId, target.userId()),
            requests.findByFromIdAndToId(userId, target.userId()).filter(r -> "pending".equals(r.status)).isPresent(),
            requests.countByFromIdAndCreatedAtAfter(userId, Instant.now().truncatedTo(ChronoUnit.DAYS)));
        ContactPolicy.canRequest(userId.equals(target.userId()), graph, me.status())
            .ifPresent(d -> { throw new BusinessException(d.name().toLowerCase(), d.message, 422); });
        ContactRequestEntity r = requests.findByFromIdAndToId(userId, target.userId()).orElseGet(ContactRequestEntity::new);
        r.fromId = userId;
        r.toId = target.userId();
        r.fromName = me.fullName();
        r.fromMatricule = me.matricule();
        r.toName = target.fullName();
        r.toMatricule = target.matricule();
        r.status = "pending";
        r.source = source;
        r.createdAt = Instant.now();
        requests.save(r);
        events.publish(Topics.SOCIAL, DomainEvent.of(Topics.CONTACT_REQUESTED, target.userId().toString(),
            Map.of("toUserId", target.userId().toString(), "fromName", me.fullName())));
        hub.toUser(target.userId(), "contact.request", Map.of("id", r.id, "from", Map.of("id", userId, "fullName", me.fullName(), "matricule", me.matricule())));
        return r;
    }

    /** Une demande ignorée n'est pas signalée à l'expéditeur. */
    @Transactional
    public void answer(UUID userId, UUID requestId, boolean accept) {
        ContactRequestEntity r = requests.findById(requestId).filter(x -> x.toId.equals(userId)).orElseThrow(() -> BusinessException.notFound("Demande introuvable."));
        r.status = accept ? "accepted" : "ignored";
        if (accept) {
            link(r.toId, r.fromId, r.fromName, r.fromMatricule);
            link(r.fromId, r.toId, r.toName, r.toMatricule);
        }
    }

    private void link(UUID user, UUID contact, String name, String matricule) {
        if (contacts.existsByUserIdAndContactId(user, contact)) return;
        ContactEntity c = new ContactEntity();
        c.userId = user;
        c.contactId = contact;
        c.contactName = name;
        c.contactMatricule = matricule;
        contacts.save(c);
    }

    public Map<String, Object> requests(UUID userId) {
        return Map.of(
            "received", requests.findByToIdAndStatus(userId, "pending").stream().map(this::requestView).toList(),
            "sent", requests.findByFromIdOrderByCreatedAtDesc(userId).stream().map(this::requestView).toList());
    }

    private Map<String, Object> requestView(ContactRequestEntity r) {
        return Map.of("id", r.id, "status", r.status, "source", r.source, "createdAt", r.createdAt,
            "from", Map.of("id", r.fromId, "fullName", nz(r.fromName), "matricule", nz(r.fromMatricule)),
            "to", Map.of("id", r.toId, "fullName", nz(r.toName), "matricule", nz(r.toMatricule)));
    }

    public List<Map<String, Object>> contacts(UUID userId) {
        return contacts.findByUserId(userId).stream().map(c -> Map.<String, Object>of("id", c.contactId, "fullName", nz(c.contactName), "matricule", nz(c.contactMatricule))).toList();
    }

    @Transactional
    public void block(UUID userId, UUID otherId, boolean block) {
        if (block) {
            if (blocks.findByBlockerIdAndBlockedId(userId, otherId).isEmpty()) {
                BlockEntity b = new BlockEntity();
                b.blockerId = userId;
                b.blockedId = otherId;
                blocks.save(b);
            }
            contacts.deletePair(userId, otherId);
        } else {
            blocks.findByBlockerIdAndBlockedId(userId, otherId).ifPresent(blocks::delete);
        }
    }

    // --- Fil d'actu ------------------------------------------------------------------------

    public List<Map<String, Object>> feed(UUID userId, String filter) {
        access.requireRead(userId);
        var me = access.profile(userId);
        return posts.feed(PageRequest.of(0, 50)).stream()
            .filter(p -> !blocks.blockedEitherWay(userId, p.authorId))
            .filter(p -> switch (filter == null ? "all" : filter) {
                case "city" -> me.sectionId().equals(p.sectionId);
                case "official" -> p.official;
                default -> true;
            })
            .map(p -> postView(p, userId)).toList();
    }

    @Transactional
    public Map<String, Object> createPost(UUID userId, String body, String scope) {
        var me = access.profile(userId);
        if (me.status() != MemberStatus.UP_TO_DATE || access.sanctioned(userId)) throw BusinessException.forbidden("status", "Seuls les membres à jour publient dans le fil d’actu.");
        if (body == null || body.isBlank() || body.length() > MessageRules.POST_MAX) throw BusinessException.badRequest("invalid_post", "Publication vide ou trop longue (5000 caractères maximum).");
        var check = moderation.check(new CheckRequest(userId, body, "feed"));
        if (check.blocked()) throw new BusinessException("content_blocked", check.message(), 422);
        PostEntity p = new PostEntity();
        p.authorId = userId;
        p.authorName = me.fullName();
        p.authorCity = me.city();
        p.sectionId = me.sectionId();
        p.body = body;
        p.scope = scope == null ? "all" : scope;
        p.hashtags = String.join(",", MessageRules.hashtags(body));
        posts.save(p);
        return postView(p, userId);
    }

    @Transactional
    public Map<String, Object> like(UUID userId, UUID postId) {
        PostEntity p = posts.findById(postId).orElseThrow(() -> BusinessException.notFound("Publication introuvable."));
        likes.findByPostIdAndUserId(postId, userId).ifPresentOrElse(likes::delete, () -> {
            LikeEntity l = new LikeEntity();
            l.postId = postId;
            l.userId = userId;
            likes.save(l);
        });
        return postView(p, userId);
    }

    public List<CommentEntity> comments(UUID postId) {
        return comments.findByPostIdAndDeletedAtIsNullOrderByCreatedAtAsc(postId);
    }

    @Transactional
    public CommentEntity comment(UUID userId, UUID postId, String body, UUID parentId) {
        var me = access.profile(userId);
        if (me.status() != MemberStatus.UP_TO_DATE) throw BusinessException.forbidden("status", "Seuls les membres à jour commentent.");
        if (parentId != null && comments.findById(parentId).map(c -> c.parentId != null).orElse(false)) {
            throw BusinessException.badRequest("depth", "Les commentaires sont limités à deux niveaux.");
        }
        var check = moderation.check(new CheckRequest(userId, body, "comment"));
        if (check.blocked()) throw new BusinessException("content_blocked", check.message(), 422);
        CommentEntity c = new CommentEntity();
        c.postId = postId;
        c.parentId = parentId;
        c.authorId = userId;
        c.authorName = me.fullName();
        c.body = body;
        return comments.save(c);
    }

    private Map<String, Object> postView(PostEntity p, UUID viewer) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", p.id);
        m.put("author", Map.of("id", p.authorId, "fullName", p.authorName, "city", nz(p.authorCity), "isOfficial", p.official));
        m.put("body", p.body);
        m.put("scope", p.scope);
        m.put("sectionId", p.sectionId);
        m.put("isOfficial", p.official);
        m.put("isPinned", p.pinned);
        m.put("createdAt", p.createdAt);
        m.put("likes", likes.countByPostId(p.id));
        m.put("likedByMe", likes.findByPostIdAndUserId(p.id, viewer).isPresent());
        m.put("commentCount", comments.countByPostIdAndDeletedAtIsNull(p.id));
        m.put("attachments", List.of());
        m.put("hashtags", p.hashtags.isEmpty() ? List.of() : List.of(p.hashtags.split(",")));
        return m;
    }

    // --- Stories ----------------------------------------------------------------------------

    public List<Map<String, Object>> stories(UUID userId) {
        access.requireRead(userId);
        var me = access.profile(userId);
        Instant now = Instant.now();
        return stories.findByExpiresAtAfterOrderByCreatedAtAsc(now).stream()
            .filter(s -> StoryPolicy.canSee(s.authorId.equals(userId), s.official, s.visibility, me.sectionId().equals(s.authorSectionId),
                contacts.existsByUserIdAndContactId(userId, s.authorId), blocks.blockedEitherWay(userId, s.authorId), s.expiresAt, now))
            .map(s -> storyView(s, userId)).toList();
    }

    @Transactional
    public Map<String, Object> createStory(UUID userId, String kind, String text, String background, String mediaUrl, StoryPolicy.Visibility visibility) {
        var me = access.profile(userId);
        if (me.status() != MemberStatus.UP_TO_DATE || access.sanctioned(userId)) throw BusinessException.forbidden("status", "Seuls les membres à jour publient des stories.");
        if ("text".equals(kind) && (text == null || text.isBlank())) throw BusinessException.badRequest("invalid_story", "Écrivez un texte.");
        if (text != null) {
            var check = moderation.check(new CheckRequest(userId, text, "story"));
            if (check.blocked()) throw new BusinessException("content_blocked", check.message(), 422);
        }
        StoryEntity s = new StoryEntity();
        s.authorId = userId;
        s.authorName = me.fullName();
        s.authorMatricule = me.matricule();
        s.authorSectionId = me.sectionId();
        s.kind = kind;
        s.text = text;
        s.background = background;
        s.mediaUrl = mediaUrl;
        s.visibility = visibility;
        s.expiresAt = StoryPolicy.expiry(s.createdAt);
        stories.save(s);
        events.publish(Topics.SOCIAL, DomainEvent.of(Topics.STORY_PUBLISHED, s.id.toString(), Map.of("authorId", userId.toString(), "visibility", visibility.name())));
        return storyView(s, userId);
    }

    @Transactional
    public void view(UUID userId, UUID storyId) {
        if (views.existsByStoryIdAndUserId(storyId, userId)) return;
        StoryViewEntity v = new StoryViewEntity();
        v.storyId = storyId;
        v.userId = userId;
        v.viewerName = access.profile(userId).fullName();
        views.save(v);
    }

    public List<Map<String, Object>> viewers(UUID userId, UUID storyId) {
        StoryEntity s = stories.findById(storyId).orElseThrow(() -> BusinessException.notFound("Story introuvable."));
        if (!s.authorId.equals(userId)) throw BusinessException.forbidden("forbidden", "Seul l’auteur voit la liste des vues.");
        return views.findByStoryId(storyId).stream().map(v -> Map.<String, Object>of("id", v.userId, "fullName", nz(v.viewerName))).toList();
    }

    /** Expiration des stories après 24 h (§8.4) : suppression automatique. */
    @Scheduled(fixedDelayString = "${asebem.jobs.story-purge-ms:300000}")
    @Transactional
    public void purgeExpiredStories() {
        stories.deleteByExpiresAtBefore(Instant.now());
    }

    private Map<String, Object> storyView(StoryEntity s, UUID viewer) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", s.id);
        m.put("author", Map.of("id", s.authorId, "fullName", s.authorName, "matricule", nz(s.authorMatricule), "isOfficial", s.official));
        m.put("kind", s.kind);
        m.put("text", s.text);
        m.put("background", s.background);
        m.put("mediaUrl", s.mediaUrl);
        m.put("visibility", s.visibility.name().toLowerCase());
        m.put("isOfficial", s.official);
        m.put("ctaLabel", s.ctaLabel);
        m.put("ctaLink", s.ctaLink);
        m.put("createdAt", s.createdAt);
        m.put("expiresAt", s.expiresAt);
        m.put("viewedByMe", views.existsByStoryIdAndUserId(s.id, viewer));
        if (s.authorId.equals(viewer)) m.put("viewCount", views.countByStoryId(s.id));
        return m;
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }
}
