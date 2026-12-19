package ma.asebem.member.domain;

import java.util.ArrayList;
import java.util.List;
import ma.asebem.common.domain.MemberStatus;

/** Ce que le membre doit payer maintenant (R2, R3, §12.1). L'adhésion passe toujours en premier. */
public final class DuePolicy {
    private DuePolicy() {}

    public static List<ProductCode> due(boolean adhesionSettled, MemberStatus status) {
        List<ProductCode> due = new ArrayList<>();
        if (status == MemberStatus.STRUCK_OFF) return due;
        if (!adhesionSettled) due.add(ProductCode.ADHESION);
        if (status != MemberStatus.UP_TO_DATE) due.add(ProductCode.COTISATION);
        return due;
    }
}
