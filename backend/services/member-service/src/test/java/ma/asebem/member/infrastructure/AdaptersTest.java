package ma.asebem.member.infrastructure;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import ma.asebem.member.infrastructure.provider.HttpPaymentGateway;
import ma.asebem.member.infrastructure.storage.S3FileStorage;
import org.junit.jupiter.api.Test;

/** Tests unitaires des adaptateurs réels, sans appel réseau. */
class AdaptersTest {
    private static String hmac(String secret, String payload) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
    }

    @Test
    void paymentWebhookSignatureIsVerified() throws Exception {
        var gw = new HttpPaymentGateway(new HttpPaymentGateway.Settings("card", "https://prestataire.exemple", "cle", "secret-webhook",
            "/v1/checkout/sessions", "/v1/transactions/{reference}", "asebem://paiement/retour", "checkoutUrl", "status", "amount", "PAID"));
        String payload = "{\"merchantReference\":\"ASB-1\",\"providerReference\":\"P-1\"}";
        assertThat(gw.verifySignature(payload, hmac("secret-webhook", payload))).isTrue();
        assertThat(gw.verifySignature(payload, hmac("autre-secret", payload))).isFalse();
        assertThat(gw.verifySignature(payload, null)).isFalse();
    }

    @Test
    void s3PresignedUploadIsShortLivedAndPrivate() {
        var storage = new S3FileStorage("https://s3.exemple.ma", "eu-west-3", "AKIAEXEMPLE", "secret", "asebem-prive", true);
        String url = storage.presignUpload("proofs/u/1", "image/jpeg", 1234, Duration.ofMinutes(10));
        assertThat(url).startsWith("https://s3.exemple.ma/asebem-prive/proofs/u/1");
        assertThat(url).contains("X-Amz-Expires=600").contains("X-Amz-Signature=");
    }
}
