package ma.asebem.common.security;

import java.util.Set;
import java.util.UUID;

/** Utilisateur authentifié, extrait du jeton JWT vérifié. */
public record CurrentUser(UUID id, String matricule, Set<String> roles, String sectionId) {
    public boolean hasRole(String role) {
        return roles.contains(role);
    }

    public boolean isBureau() {
        return roles.stream().anyMatch(r -> !r.equals("member") && !r.equals("visitor") && !r.equals("card_verifier"));
    }
}
