package ma.asebem.member.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import ma.asebem.common.domain.Matricule;
import ma.asebem.common.domain.MemberStatus;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

/** Tests unitaires des règles métier du service membres (sans Spring ni base). */
class MemberDomainTest {
    private static Instant at(String s) { return Instant.parse(s); }

    @Nested
    class Status {
        private final Optional<Instant> end = Optional.of(at("2027-09-30T23:59:59Z"));

        @Test void createdWhenAdhesionUnpaid() {
            assertThat(MemberStatusPolicy.compute(false, Optional.empty(), false, false, at("2027-01-01T00:00:00Z"))).isEqualTo(MemberStatus.CREATED);
        }
        @Test void upToDateDuringPeriod() {
            assertThat(MemberStatusPolicy.compute(true, end, false, false, at("2027-05-01T00:00:00Z"))).isEqualTo(MemberStatus.UP_TO_DATE);
        }
        @Test void lateWithinSixMonths() {
            assertThat(MemberStatusPolicy.compute(true, end, false, false, at("2027-12-01T00:00:00Z"))).isEqualTo(MemberStatus.LATE);
        }
        @Test void inactiveAfterSixMonths() {
            assertThat(MemberStatusPolicy.compute(true, end, false, false, at("2028-05-01T00:00:00Z"))).isEqualTo(MemberStatus.INACTIVE);
        }
        @Test void suspensionWins() {
            assertThat(MemberStatusPolicy.compute(true, end, true, false, at("2027-05-01T00:00:00Z"))).isEqualTo(MemberStatus.SUSPENDED);
        }
        @Test void lateMemberWritesOnlyGeneralAndDirect() {
            assertThat(MemberStatus.LATE.canWriteGeneral()).isTrue();
            assertThat(MemberStatus.LATE.canWriteDirect()).isTrue();
            assertThat(MemberStatus.LATE.canWriteReserved()).isFalse();
            assertThat(MemberStatus.INACTIVE.canReachEmergency()).isTrue();
            assertThat(MemberStatus.STRUCK_OFF.canReachEmergency()).isFalse();
        }
    }

    @Test void fixedPeriodAlignedOnAcademicYear() {
        Period p = new FixedPeriodStrategy(10, 1).periodFor(at("2027-02-10T10:00:00Z"));
        assertThat(p.start()).isEqualTo(at("2026-10-01T00:00:00Z"));
        assertThat(p.end()).isEqualTo(at("2027-09-30T23:59:59Z"));
    }

    @Test void rollingPeriodIsTwelveMonths() {
        Period p = new RollingPeriodStrategy().periodFor(at("2027-02-10T00:00:00Z"));
        assertThat(p.end()).isEqualTo(at("2028-02-09T23:59:59Z"));
    }

    @Test void paymentStateMachine() {
        assertThat(PaymentStatus.INITIATED.canMoveTo(PaymentStatus.PAID)).isTrue();
        assertThat(PaymentStatus.PENDING.canMoveTo(PaymentStatus.REJECTED)).isTrue();
        assertThatThrownBy(() -> PaymentStatus.REJECTED.moveTo(PaymentStatus.PAID)).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> PaymentStatus.PAID.moveTo(PaymentStatus.REJECTED)).isInstanceOf(IllegalStateException.class);
        assertThat(PaymentMethod.TRANSFER.initialStatus()).isEqualTo(PaymentStatus.PENDING);
        assertThat(PaymentMethod.CARD.initialStatus()).isEqualTo(PaymentStatus.INITIATED);
    }

    @Test void firstYearPaysAdhesionThenCotisation() {
        assertThat(DuePolicy.due(false, MemberStatus.CREATED)).containsExactly(ProductCode.ADHESION, ProductCode.COTISATION);
        assertThat(DuePolicy.due(true, MemberStatus.LATE)).containsExactly(ProductCode.COTISATION);
        assertThat(DuePolicy.due(true, MemberStatus.UP_TO_DATE)).isEmpty();
    }

    @Test void receiptNumbering() {
        assertThat(ReceiptNumber.format(2027, 123)).isEqualTo("REC-2027-000123");
    }

    @Test void matriculeParsing() {
        assertThat(Matricule.parse("asebem 2026 0142").value()).isEqualTo("ASEBEM-2026-0142");
        assertThat(Matricule.of(2026, 7).value()).isEqualTo("ASEBEM-2026-0007");
        assertThatThrownBy(() -> Matricule.parse("ASEBEM-2026-0000")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test void cardTokenSignedAndExpiring() {
        CardTokenSigner signer = new CardTokenSigner("un-secret-de-test-suffisamment-long-0123");
        UUID card = UUID.randomUUID();
        Instant now = at("2027-01-01T10:00:00Z");
        String token = signer.sign(card, now.plusSeconds(60), false);
        assertThat(signer.verify(token, now)).contains(card);
        assertThat(signer.verify(token, now.plusSeconds(61))).isEmpty();
        assertThat(signer.verify(token.substring(0, token.length() - 2) + "xx", now)).isEmpty();
        assertThat(token).doesNotContain("ASEBEM");
    }

    @Test void reminderDays() {
        Instant end = at("2027-09-30T00:00:00Z");
        assertThat(ReminderSchedule.isReminderDay(end, at("2027-08-31T09:00:00Z"))).isTrue();
        assertThat(ReminderSchedule.isReminderDay(end, at("2027-09-15T09:00:00Z"))).isFalse();
        assertThat(ReminderSchedule.datesFor(end)).hasSize(7);
    }
}
