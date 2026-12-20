package ma.asebem.member.infrastructure.provider;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.HexFormat;
import java.util.Map;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import ma.asebem.member.domain.port.PaymentProviderGateway;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

/**
 * Adaptateur pour un prestataire réel à page de paiement hébergée (Mobile Money, carte).
 * Le contrat suivi est celui de la plupart des agrégateurs africains et marocains :
 * création d'une session (POST) qui renvoie l'URL de paiement, notification signée en
 * HMAC SHA 256, puis vérification par un second appel (GET) avant toute validation (§12.4).
 * Les chemins et les noms de champs sont configurables pour coller au prestataire retenu.
 */
public class HttpPaymentGateway implements PaymentProviderGateway {
    public record Settings(String name, String baseUrl, String apiKey, String webhookSecret, String createPath, String verifyPath,
                           String returnUrl, String checkoutUrlField, String statusField, String amountField, String paidValue) {}

    private final Settings s;
    private final RestClient client;

    public HttpPaymentGateway(Settings settings) {
        this.s = settings;
        SimpleClientHttpRequestFactory f = new SimpleClientHttpRequestFactory();
        f.setConnectTimeout(Duration.ofSeconds(5));
        f.setReadTimeout(Duration.ofSeconds(15));
        this.client = RestClient.builder().baseUrl(settings.baseUrl()).requestFactory(f)
            .defaultHeader("Authorization", "Bearer " + settings.apiKey()).build();
    }

    @Override
    public String name() {
        return s.name();
    }

    @Override
    @SuppressWarnings("unchecked")
    public String initiate(String merchantReference, BigDecimal amount, String description) {
        Map<String, Object> res = client.post().uri(s.createPath())
            // Montant en texte à deux décimales : un nombre JSON perdrait l'échelle (300.00 deviendrait 300.0)
            .body(Map.of("reference", merchantReference, "amount", amount.setScale(2, java.math.RoundingMode.UNNECESSARY).toPlainString(), "currency", "MAD", "description", description, "returnUrl", s.returnUrl()))
            .retrieve().body(Map.class);
        Object url = res == null ? null : res.get(s.checkoutUrlField());
        if (url == null) throw new IllegalStateException("Le prestataire " + s.name() + " n'a pas renvoyé d'URL de paiement");
        return url.toString();
    }

    @Override
    @SuppressWarnings("unchecked")
    public boolean confirmPaid(String providerReference, BigDecimal expectedAmount) {
        Map<String, Object> res = client.get().uri(s.verifyPath(), providerReference).retrieve().body(Map.class);
        if (res == null) return false;
        boolean paid = s.paidValue().equalsIgnoreCase(String.valueOf(res.get(s.statusField())));
        Object amount = res.get(s.amountField());
        // Le montant confirmé doit être exactement celui attendu : jamais de validation partielle
        return paid && amount != null && new BigDecimal(amount.toString()).compareTo(expectedAmount) == 0;
    }

    @Override
    public boolean verifySignature(String payload, String signature) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(s.webhookSecret().getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            String expected = HexFormat.of().formatHex(mac.doFinal(payload.getBytes(StandardCharsets.UTF_8)));
            return signature != null && MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8), signature.toLowerCase().getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            return false;
        }
    }
}
