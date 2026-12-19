package ma.asebem.member.infrastructure.provider;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import ma.asebem.member.domain.port.PaymentProviderGateway;

/**
 * Adaptateur de démonstration et de recette : simule un prestataire (Mobile Money ou carte).
 * Les prestataires réels (choisis par le Bureau, §22) implémentent le même port.
 */
public class SandboxPaymentGateway implements PaymentProviderGateway {
    private final String name;
    private final String baseUrl;
    private final byte[] webhookSecret;

    public SandboxPaymentGateway(String name, String baseUrl, String webhookSecret) {
        this.name = name;
        this.baseUrl = baseUrl;
        this.webhookSecret = webhookSecret.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    public String name() {
        return name;
    }

    @Override
    public String initiate(String merchantReference, BigDecimal amount, String description) {
        return baseUrl + "/checkout?ref=" + merchantReference + "&amount=" + amount.toPlainString();
    }

    @Override
    public boolean confirmPaid(String providerReference, BigDecimal expectedAmount) {
        return providerReference != null && !providerReference.isBlank();
    }

    @Override
    public boolean verifySignature(String payload, String signature) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(webhookSecret, "HmacSHA256"));
            String expected = HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
            return signature != null && MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), signature.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            return false;
        }
    }
}
