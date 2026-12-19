package ma.asebem.member.domain.port;

import java.math.BigDecimal;

/**
 * Port (architecture hexagonale) vers un prestataire de paiement électronique.
 * Chaque prestataire est branché par un adaptateur (patron Adapter).
 */
public interface PaymentProviderGateway {
    String name();

    /** Crée la session de paiement chez le prestataire et retourne l'URL de redirection. */
    String initiate(String merchantReference, BigDecimal amount, String description);

    /** Second appel de vérification après la notification serveur à serveur (§12.4). */
    boolean confirmPaid(String providerReference, BigDecimal expectedAmount);

    /** Vérifie la signature de la notification reçue. */
    boolean verifySignature(String payload, String signature);
}
