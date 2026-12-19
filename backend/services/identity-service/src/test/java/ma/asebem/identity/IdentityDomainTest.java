package ma.asebem.identity;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import ma.asebem.identity.domain.LockoutPolicy;
import ma.asebem.identity.domain.OneTimeCode;
import ma.asebem.identity.domain.PasswordPolicy;
import org.junit.jupiter.api.Test;

class IdentityDomainTest {
    @Test void passwordPolicy() {
        assertThat(PasswordPolicy.violations("court", null, null)).isNotEmpty();
        assertThat(PasswordPolicy.violations("azertyuiop", null, null)).contains("Ce mot de passe est trop courant.");
        assertThat(PasswordPolicy.violations("Monxx20260142", "ASEBEM-2026-0142", null)).isNotEmpty();
        assertThat(PasswordPolicy.violations("Soleil-de-Cotonou", "ASEBEM-2026-0142", "aicha@gmail.com")).isEmpty();
    }

    @Test void progressiveLockout() {
        assertThat(LockoutPolicy.lockFor(4)).isEqualTo(Duration.ZERO);
        assertThat(LockoutPolicy.lockFor(5)).isEqualTo(Duration.ofMinutes(15));
        assertThat(LockoutPolicy.lockFor(10)).isEqualTo(Duration.ofMinutes(30));
        assertThat(LockoutPolicy.lockFor(15)).isEqualTo(Duration.ofMinutes(60));
    }

    @Test void oneTimeCode() {
        Instant now = Instant.parse("2027-01-01T10:00:00Z");
        String hash = OneTimeCode.hash("123456");
        assertThat(OneTimeCode.check(hash, now.plusSeconds(600), null, 0, "123456", now)).isEqualTo(OneTimeCode.Check.OK);
        assertThat(OneTimeCode.check(hash, now.plusSeconds(600), null, 0, "000000", now)).isEqualTo(OneTimeCode.Check.WRONG);
        assertThat(OneTimeCode.check(hash, now.minusSeconds(1), null, 0, "123456", now)).isEqualTo(OneTimeCode.Check.EXPIRED);
        assertThat(OneTimeCode.check(hash, now.plusSeconds(600), null, 5, "123456", now)).isEqualTo(OneTimeCode.Check.TOO_MANY_ATTEMPTS);
        assertThat(OneTimeCode.check(hash, now.plusSeconds(600), now, 0, "123456", now)).isEqualTo(OneTimeCode.Check.USED);
        assertThat(OneTimeCode.generate()).matches("\\d{6}");
        assertThat(OneTimeCode.mask("aicha@gmail.com")).isEqualTo("ai***@gmail.com");
    }
}
