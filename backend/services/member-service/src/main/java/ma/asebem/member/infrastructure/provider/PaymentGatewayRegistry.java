package ma.asebem.member.infrastructure.provider;

import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.List;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.member.domain.PaymentMethod;
import ma.asebem.member.domain.port.PaymentProviderGateway;

/** Patron Factory : fournit l'adaptateur de prestataire correspondant au moyen de paiement. */
public class PaymentGatewayRegistry {
    private final Map<String, PaymentProviderGateway> byName;
    private final Map<PaymentMethod, String> routing;

    public PaymentGatewayRegistry(List<PaymentProviderGateway> gateways, Map<PaymentMethod, String> routing) {
        this.byName = gateways.stream().collect(Collectors.toMap(PaymentProviderGateway::name, Function.identity()));
        this.routing = routing;
    }

    public PaymentProviderGateway forMethod(PaymentMethod method) {
        String name = routing.get(method);
        if (name == null || !byName.containsKey(name)) throw BusinessException.badRequest("no_provider", "Aucun prestataire pour ce moyen de paiement.");
        return byName.get(name);
    }

    public PaymentProviderGateway byName(String name) {
        PaymentProviderGateway g = byName.get(name);
        if (g == null) throw BusinessException.notFound("Prestataire inconnu.");
        return g;
    }
}
