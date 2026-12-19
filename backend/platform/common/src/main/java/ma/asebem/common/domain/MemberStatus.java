package ma.asebem.common.domain;

/** États d'un membre (cahier §2, décision D-01). Partagé par tous les services. */
public enum MemberStatus {
    CREATED, UP_TO_DATE, LATE, INACTIVE, SUSPENDED, STRUCK_OFF;

    public boolean canReadMembers() {
        return this == UP_TO_DATE || this == LATE || this == SUSPENDED;
    }

    public boolean canWriteGeneral() {
        return this == UP_TO_DATE || this == LATE;
    }

    public boolean canWriteReserved() {
        return this == UP_TO_DATE;
    }

    public boolean canWriteDirect() {
        return this == UP_TO_DATE || this == LATE;
    }

    public boolean canUseServices() {
        return this == UP_TO_DATE;
    }

    /** Urgences et cellule d'écoute : sans condition, sauf radiation (R4, D-02). */
    public boolean canReachEmergency() {
        return this != STRUCK_OFF;
    }
}
