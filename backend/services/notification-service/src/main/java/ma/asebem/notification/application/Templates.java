package ma.asebem.notification.application;

import java.util.Map;

/** Textes des notifications (français, sans tiret long). */
public final class Templates {
    private Templates() {}

    public static String subject(String template) {
        return switch (template) {
            case "code.activation" -> "Votre code d’activation ASEBEM";
            case "code.registration" -> "Confirmez votre inscription ASEBEM";
            case "code.reset" -> "Réinitialisation de votre mot de passe";
            case "code.2fa" -> "Votre code de connexion";
            case "matricule" -> "Bienvenue à l’ASEBEM : votre matricule";
            case "reminder" -> "Votre cotisation ASEBEM";
            case "lock" -> "Tentatives de connexion sur votre compte";
            case "threat" -> "Alerte : menace signalée";
            case "payment.rejected" -> "Paiement non validé";
            default -> "ASEBEM";
        };
    }

    public static String body(String template, Map<String, Object> d) {
        return switch (template) {
            case "code.activation", "code.registration", "code.reset", "code.2fa" ->
                "Votre code : " + d.get("code") + "\nIl est valable 10 minutes et ne sert qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.";
            case "matricule" -> "Bonjour " + d.get("firstName") + ",\nVotre matricule est " + d.get("matricule") + ". Il vous sert désormais à vous connecter à l’application.";
            case "reminder" -> "Votre carte membre est valide jusqu’au " + d.get("validUntil") + ". Pensez à renouveler votre cotisation de 100 DH dans l’application.";
            case "lock" -> "Plusieurs tentatives de connexion ont échoué. Votre compte est bloqué temporairement. Si ce n’était pas vous, changez votre mot de passe.";
            case "threat" -> "Un contenu a été signalé pour menace et attend une décision immédiate dans la file de modération.";
            case "payment.rejected" -> "Votre paiement n’a pas été validé. Motif : " + d.get("reason");
            default -> String.valueOf(d.getOrDefault("body", ""));
        };
    }
}
