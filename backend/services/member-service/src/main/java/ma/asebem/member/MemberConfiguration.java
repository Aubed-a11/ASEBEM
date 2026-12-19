package ma.asebem.member;

import java.util.List;
import java.util.Map;
import ma.asebem.member.domain.CardTokenSigner;
import ma.asebem.member.domain.MembershipPeriodStrategy;
import ma.asebem.member.domain.PaymentMethod;
import ma.asebem.member.domain.port.PaymentProviderGateway;
import ma.asebem.member.infrastructure.provider.PaymentGatewayRegistry;
import ma.asebem.member.infrastructure.provider.SandboxPaymentGateway;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class MemberConfiguration {
    @Bean
    MembershipPeriodStrategy periodStrategy(@Value("${asebem.membership.period-mode:fixed}") String mode,
                                            @Value("${asebem.membership.fixed-start-month:10}") int month,
                                            @Value("${asebem.membership.fixed-start-day:1}") int day) {
        return MembershipPeriodStrategy.of(mode, month, day);
    }

    @Bean
    CardTokenSigner cardTokenSigner(@Value("${asebem.card.secret}") String secret) {
        return new CardTokenSigner(secret);
    }

    @Bean
    List<PaymentProviderGateway> paymentGateways(@Value("${asebem.payments.sandbox-url}") String url, @Value("${asebem.payments.webhook-secret}") String secret) {
        return List.of(new SandboxPaymentGateway("mobile-money", url, secret), new SandboxPaymentGateway("card", url, secret));
    }

    @Bean
    PaymentGatewayRegistry paymentGatewayRegistry(List<PaymentProviderGateway> gateways) {
        return new PaymentGatewayRegistry(gateways, Map.of(PaymentMethod.MOBILE_MONEY, "mobile-money", PaymentMethod.CARD, "card"));
    }
}
