package ma.asebem.social;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import ma.asebem.common.domain.MemberStatus;
import ma.asebem.social.domain.*;
import ma.asebem.social.domain.WritePolicy.ChannelView;
import ma.asebem.social.domain.WritePolicy.Context;
import ma.asebem.social.domain.WritePolicy.Denial;
import org.junit.jupiter.api.Test;

class SocialDomainTest {
    private static Context ctx(MemberStatus s) { return new Context(s, Set.of("member"), "sec-rabat", false); }

    @Test void lateMemberWritesInGeneralButNotInCity() {
        var general = new ChannelView(ChannelType.GENERAL, "", false, false, true);
        var rabat = new ChannelView(ChannelType.CITY, "sec-rabat", false, false, true);
        assertThat(WritePolicy.check(general, ctx(MemberStatus.LATE))).isEmpty();
        assertThat(WritePolicy.check(rabat, ctx(MemberStatus.LATE))).contains(Denial.LATE_GENERAL_ONLY);
        assertThat(WritePolicy.check(rabat, ctx(MemberStatus.UP_TO_DATE))).isEmpty();
        assertThat(WritePolicy.check(general, ctx(MemberStatus.INACTIVE))).contains(Denial.NO_WRITE);
    }

    @Test void otherCityIsReadOnlyAndAnnouncementsReserved() {
        var casa = new ChannelView(ChannelType.CITY, "sec-casa", false, false, false);
        var ann = new ChannelView(ChannelType.ANNOUNCEMENTS, "", false, false, true);
        assertThat(WritePolicy.check(casa, ctx(MemberStatus.UP_TO_DATE))).contains(Denial.OTHER_CITY);
        assertThat(WritePolicy.check(ann, ctx(MemberStatus.UP_TO_DATE))).contains(Denial.ANNOUNCEMENTS_BUREAU_ONLY);
        assertThat(WritePolicy.check(ann, new Context(MemberStatus.UP_TO_DATE, Set.of("communication"), "sec-rabat", false))).isEmpty();
        assertThat(WritePolicy.check(casa, new Context(MemberStatus.UP_TO_DATE, Set.of("member"), "sec-rabat", true))).contains(Denial.SANCTIONED);
    }

    @Test void messageRules() {
        assertThat(MessageRules.validateMessage("  ", 0, false, false)).contains("Le message est vide.");
        assertThat(MessageRules.validateMessage("x".repeat(4001), 0, false, false)).isPresent();
        assertThat(MessageRules.validateMessage("Salut @canal", 0, false, false)).isPresent();
        assertThat(MessageRules.validateMessage("Salut @canal", 0, false, true)).isEmpty();
        assertThat(MessageRules.validatePoll("Q ?", List.of("a", "A"))).isPresent();
        assertThat(MessageRules.validatePoll("Q ?", List.of("a", "b"))).isEmpty();
        Instant t = Instant.parse("2027-01-01T10:00:00Z");
        assertThat(MessageRules.canEdit("u", "u", t, t.plusSeconds(14 * 60))).isTrue();
        assertThat(MessageRules.canEdit("u", "u", t, t.plusSeconds(16 * 60))).isFalse();
        assertThat(MessageRules.hashtags("Rdv #Triduum2027 et #Triduum2027")).containsExactly("Triduum2027");
        assertThat(MessageRules.slowModeWait(30, t, t.plusSeconds(10), false)).isEqualTo(20);
    }

    @Test void contactsAndDirectMessages() {
        var free = new ContactPolicy.Graph(false, false, false, 0);
        assertThat(ContactPolicy.canRequest(true, free, MemberStatus.UP_TO_DATE)).contains(ContactPolicy.Denial.SELF);
        assertThat(ContactPolicy.canRequest(false, free, MemberStatus.LATE)).contains(ContactPolicy.Denial.STATUS);
        assertThat(ContactPolicy.canRequest(false, new ContactPolicy.Graph(false, false, false, 20), MemberStatus.UP_TO_DATE)).contains(ContactPolicy.Denial.DAILY_LIMIT);
        assertThat(ContactPolicy.canRequest(false, free, MemberStatus.UP_TO_DATE)).isEmpty();
        assertThat(ContactPolicy.canSendDirect(true, false, MemberStatus.LATE)).isTrue();
        assertThat(ContactPolicy.canSendDirect(true, false, MemberStatus.INACTIVE)).isFalse();
        assertThat(ContactPolicy.canSendDirect(false, false, MemberStatus.UP_TO_DATE)).isFalse();
    }

    @Test void storyVisibility() {
        Instant now = Instant.parse("2027-01-01T12:00:00Z");
        Instant exp = now.plusSeconds(3600);
        assertThat(StoryPolicy.canSee(false, false, StoryPolicy.Visibility.CONTACTS, true, false, false, exp, now)).isFalse();
        assertThat(StoryPolicy.canSee(false, false, StoryPolicy.Visibility.CITY, true, false, false, exp, now)).isTrue();
        assertThat(StoryPolicy.canSee(false, true, StoryPolicy.Visibility.CONTACTS, false, false, false, exp, now)).isTrue();
        assertThat(StoryPolicy.canSee(false, false, StoryPolicy.Visibility.ALL, false, false, true, exp, now)).isFalse();
        assertThat(StoryPolicy.canSee(true, false, StoryPolicy.Visibility.ALL, false, false, false, now.minusSeconds(1), now)).isFalse();
    }
}
