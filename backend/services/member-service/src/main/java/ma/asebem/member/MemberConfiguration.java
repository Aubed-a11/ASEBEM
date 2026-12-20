package ma.asebem.member;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import ma.asebem.member.domain.CardTokenSigner;
import ma.asebem.member.domain.MembershipPeriodStrategy;
import ma.asebem.member.domain.PaymentMethod;
import ma.asebem.member.domain.port.FileStorage;
import ma.asebem.member.domain.port.PaymentProviderGateway;
import ma.asebem.member.infrastructure.provider.HttpPaymentGateway;
import ma.asebem.member.infrastructure.provider.PaymentGatewayRegistry;
import ma.asebem.member.infrastructure.provider.SandboxPaymentGateway;
import ma.asebem.member.infrastructure.storage.S3FileStorage;
import ma.asebem.member.infrastructure.storage.SandboxFileStorage;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;

/**
 * Choix des adaptateurs par configuration. Par défaut tout est en mode démo ; le passage
 * aux prestataires réels se fait par variables d'environnement, sans changer de code.
 */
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

    /** Un prestataire par moyen électronique : « mobile-money » et « card ». Mode sandbox ou http. */
    @Bean
    List<PaymentProviderGateway> paymentGateways(Environment env, @Value("${asebem.payments.sandbox-url}") String url,
                                                 @Value("${asebem.payments.webhook-secret}") String secret) {
        List<PaymentProviderGateway> list = new ArrayList<>();
        for (String name : List.of("mobile-money", "card")) {
            String prefix = "asebem.payments.providers." + name + ".";
            if ("http".equals(env.getProperty(prefix + "mode", "sandbox"))) {
                list.add(new HttpPaymentGateway(new HttpPaymentGateway.Settings(
                    name,
                    env.getRequiredProperty(prefix + "base-url"),
                    env.getRequiredProperty(prefix + "api-key"),
                    env.getRequiredProperty(prefix + "webhook-secret"),
                    env.getProperty(prefix + "create-path", "/v1/checkout/sessions"),
                    env.getProperty(prefix + "verify-path", "/v1/transactions/{reference}"),
                    env.getProperty(prefix + "return-url", "asebem://paiement/retour"),
                    env.getProperty(prefix + "checkout-url-field", "checkoutUrl"),
                    env.getProperty(prefix + "status-field", "status"),
                    env.getProperty(prefix + "amount-field", "amount"),
                    env.getProperty(prefix + "paid-value", "PAID"))));
            } else {
                list.add(new SandboxPaymentGateway(name, url, secret));
            }
        }
        return list;
    }

    @Bean
    PaymentGatewayRegistry paymentGatewayRegistry(List<PaymentProviderGateway> gateways) {
        return new PaymentGatewayRegistry(gateways, Map.of(PaymentMethod.MOBILE_MONEY, "mobile-money", PaymentMethod.CARD, "card"));
    }

    @Bean
    FileStorage fileStorage(Environment env) {
        if ("s3".equals(env.getProperty("asebem.storage.mode", "sandbox"))) {
            return new S3FileStorage(
                env.getProperty("asebem.storage.endpoint", ""),
                env.getProperty("asebem.storage.region", "eu-west-3"),
                env.getRequiredProperty("asebem.storage.access-key"),
                env.getRequiredProperty("asebem.storage.secret-key"),
                env.getRequiredProperty("asebem.storage.bucket"),
                Boolean.parseBoolean(env.getProperty("asebem.storage.path-style", "true")));
        }
        return new SandboxFileStorage(env.getProperty("asebem.storage.upload-base", "https://stockage.asebem.ma/upload"));
    }
}
