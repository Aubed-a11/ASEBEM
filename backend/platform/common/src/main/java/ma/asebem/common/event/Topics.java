package ma.asebem.common.event;

/** Sujets Kafka et types d'événements partagés. */
public final class Topics {
    private Topics() {}

    public static final String IDENTITY = "asebem.identity";
    public static final String MEMBERSHIP = "asebem.membership";
    public static final String SOCIAL = "asebem.social";
    public static final String MODERATION = "asebem.moderation";
    public static final String GAMES = "asebem.games";
    public static final String DEAD_LETTER_SUFFIX = ".DLT";

    // Types d'événements
    public static final String USER_ACTIVATED = "UserActivated";
    public static final String LOGIN_LOCKED = "LoginLocked";
    public static final String MATRICULE_ASSIGNED = "MatriculeAssigned";
    public static final String PAYMENT_VALIDATED = "PaymentValidated";
    public static final String PAYMENT_REJECTED = "PaymentRejected";
    public static final String MEMBER_STATUS_CHANGED = "MemberStatusChanged";
    public static final String MEMBERSHIP_REMINDER = "MembershipReminder";
    public static final String MESSAGE_CREATED = "MessageCreated";
    public static final String CONTACT_REQUESTED = "ContactRequested";
    public static final String STORY_PUBLISHED = "StoryPublished";
    public static final String REPORT_FILED = "ReportFiled";
    public static final String THREAT_ALERT = "ThreatAlert";
    public static final String SANCTION_APPLIED = "SanctionApplied";
    public static final String CONTENT_HIDDEN = "ContentHidden";
    public static final String POINTS_AWARDED = "PointsAwarded";
}
