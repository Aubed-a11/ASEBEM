package ma.asebem.member.infrastructure;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import java.math.BigDecimal;
import ma.asebem.member.infrastructure.provider.HttpPaymentGateway;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Le connecteur de paiement contre un faux prestataire à page de paiement hébergée. */
class HttpPaymentGatewayTest {
    private WireMockServer provider;
    private HttpPaymentGateway gateway;

    @BeforeEach
    void setUp() {
        provider = new WireMockServer(WireMockConfiguration.options().dynamicPort());
        provider.start();
        gateway = new HttpPaymentGateway(new HttpPaymentGateway.Settings("mobile-money", provider.baseUrl(), "cle-api", "secret",
            "/v1/checkout/sessions", "/v1/transactions/{reference}", "asebem://paiement/retour", "checkoutUrl", "status", "amount", "PAID"));
    }

    @AfterEach
    void tearDown() {
        provider.stop();
    }

    @Test
    void initiateCreatesAHostedSessionAndReturnsItsUrl() {
        provider.stubFor(post("/v1/checkout/sessions").willReturn(okJson("{\"checkoutUrl\":\"https://paiement.exemple/s/abc\"}")));
        String url = gateway.initiate("ASB-123", new BigDecimal("300.00"), "ASEBEM [ADHESION, COTISATION]");
        assertThat(url).isEqualTo("https://paiement.exemple/s/abc");
        provider.verify(postRequestedFor(urlEqualTo("/v1/checkout/sessions"))
            .withHeader("Authorization", equalTo("Bearer cle-api"))
            .withRequestBody(matchingJsonPath("$.reference", equalTo("ASB-123")))
            .withRequestBody(matchingJsonPath("$.currency", equalTo("MAD")))
            .withRequestBody(matchingJsonPath("$.amount", equalTo("300.00"))));
    }

    @Test
    void missingCheckoutUrlIsAnError() {
        provider.stubFor(post("/v1/checkout/sessions").willReturn(okJson("{}")));
        assertThatThrownBy(() -> gateway.initiate("ASB-1", BigDecimal.TEN, "x")).isInstanceOf(IllegalStateException.class);
    }

    @Test
    void paymentConfirmedOnlyWhenPaidWithExactAmount() {
        provider.stubFor(get("/v1/transactions/P-OK").willReturn(okJson("{\"status\":\"PAID\",\"amount\":\"300.00\"}")));
        provider.stubFor(get("/v1/transactions/P-PARTIEL").willReturn(okJson("{\"status\":\"PAID\",\"amount\":\"100.00\"}")));
        provider.stubFor(get("/v1/transactions/P-ATTENTE").willReturn(okJson("{\"status\":\"PENDING\",\"amount\":\"300.00\"}")));
        BigDecimal total = new BigDecimal("300.00");
        assertThat(gateway.confirmPaid("P-OK", total)).isTrue();
        assertThat(gateway.confirmPaid("P-PARTIEL", total)).isFalse();
        assertThat(gateway.confirmPaid("P-ATTENTE", total)).isFalse();
    }
}
