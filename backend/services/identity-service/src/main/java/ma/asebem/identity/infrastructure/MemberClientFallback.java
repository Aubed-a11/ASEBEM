package ma.asebem.identity.infrastructure;

import java.util.UUID;
import ma.asebem.common.domain.BusinessException;
import org.springframework.cloud.openfeign.FallbackFactory;
import org.springframework.stereotype.Component;

/**
 * Repli du disjoncteur (patron Circuit Breaker) : si le service membres ne répond pas,
 * l'inscription échoue proprement (la transaction est annulée) au lieu de bloquer.
 */
@Component
public class MemberClientFallback implements FallbackFactory<MemberClient> {
    @Override
    public MemberClient create(Throwable cause) {
        return new MemberClient() {
            @Override
            public MemberStatus register(RegisterMember request) {
                if (cause instanceof BusinessException be) throw be;
                throw new BusinessException("member_service_unavailable", "Service momentanément indisponible, réessayez dans un instant.", 503);
            }

            @Override
            public MemberStatus status(UUID userId) {
                throw new BusinessException("member_service_unavailable", "Service momentanément indisponible.", 503);
            }
        };
    }
}
