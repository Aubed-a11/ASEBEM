package ma.asebem.games.api;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.games.application.GamesService;
import ma.asebem.games.domain.Scoring;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

/** Routes du cahier §15.4 (jeux). */
@RestController
@RequestMapping("/api/v1")
public class GamesController {
    private static final Map<String, String> CITIES = Map.of("sec-rabat", "Rabat", "sec-casa", "Casablanca", "sec-fes", "Fès", "sec-marrakech", "Marrakech",
        "sec-tanger", "Tanger", "sec-oujda", "Oujda", "sec-agadir", "Agadir", "sec-meknes", "Meknès");
    private final GamesService games;

    public GamesController(GamesService games) {
        this.games = games;
    }

    public record Answer(UUID questionId, Integer choiceIndex, long elapsedMs) {}
    public record Move(int pit) {}
    public record Invite(UUID userId) {}
    public record Prediction(UUID matchId, int home, int away) {}

    @GetMapping("/games/quiz/today")
    public Map<String, Object> quiz(CurrentUser u) { return games.quizToday(u); }

    @PostMapping("/games/quiz/{session}/answer")
    public Map<String, Object> answer(CurrentUser u, @PathVariable UUID session, @RequestBody Answer a) {
        return games.answer(u, session, a.questionId(), a.choiceIndex(), a.elapsedMs());
    }

    @PostMapping("/games/adji/matchmaking")
    public Map<String, Object> matchmaking(CurrentUser u) {
        // Sans adversaire humain disponible, partie contre l'ordinateur (identifiant nul)
        return games.startAdji(u, new UUID(0, 0), "Ordinateur ASEBEM");
    }

    @PostMapping("/games/adji/invite")
    public Map<String, Object> invite(CurrentUser u, @RequestBody Invite i) { return games.startAdji(u, i.userId(), null); }

    @PostMapping("/games/adji/{id}/move")
    public Map<String, Object> move(CurrentUser u, @PathVariable UUID id, @RequestBody Move m) {
        return games.play(u, id, m.pit(), true);
    }

    @GetMapping("/games/predictions")
    public List<Map<String, Object>> matches(CurrentUser u) { return games.matches(u.id()); }

    @PostMapping("/games/predictions")
    public ResponseEntity<Void> predict(CurrentUser u, @RequestBody Prediction p) {
        games.predict(u.id(), p.matchId(), p.home(), p.away());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/bureau/games/matches/{id}/result")
    public ResponseEntity<Void> result(CurrentUser u, @PathVariable UUID id, @RequestBody Prediction p) {
        games.recordResult(u, id, p.home(), p.away());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/leaderboards")
    public List<Map<String, Object>> leaderboard(CurrentUser u, @RequestParam(defaultValue = "city") String scope) { return games.leaderboard(u, scope); }

    @GetMapping("/leaderboards/cities")
    public List<Scoring.CityRank> cup() {
        // Effectifs à jour par ville : en production, fournis par le service membres (OpenFeign) et mis en cache
        Map<String, Long> members = Map.of("sec-rabat", 410L, "sec-casa", 380L, "sec-fes", 150L, "sec-marrakech", 140L, "sec-tanger", 90L, "sec-oujda", 64L, "sec-agadir", 58L, "sec-meknes", 70L);
        return games.cityCup(members, CITIES);
    }

    @GetMapping("/points/me")
    public Map<String, Object> points(CurrentUser u) { return games.myPoints(u); }
}
