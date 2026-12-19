package ma.asebem.games.application;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.time.*;
import java.util.*;
import ma.asebem.common.domain.BusinessException;
import ma.asebem.common.security.CurrentUser;
import ma.asebem.games.domain.AdjiEngine;
import ma.asebem.games.domain.Scoring;
import ma.asebem.games.infrastructure.Entities.*;
import ma.asebem.games.infrastructure.Repos.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Quiz du jour, Adji, pronostics, points et classements (§11). */
@Service
public class GamesService {
    private static final ZoneId MOROCCO = ZoneId.of("Africa/Casablanca");
    private final PointsRepository points;
    private final QuestionRepository questions;
    private final QuizSessionRepository sessions;
    private final AdjiGameRepository games;
    private final MatchRepository matches;
    private final PredictionRepository predictions;
    private final ObjectMapper mapper;

    public GamesService(PointsRepository points, QuestionRepository questions, QuizSessionRepository sessions, AdjiGameRepository games,
                        MatchRepository matches, PredictionRepository predictions, ObjectMapper mapper) {
        this.points = points;
        this.questions = questions;
        this.sessions = sessions;
        this.games = games;
        this.matches = matches;
        this.predictions = predictions;
        this.mapper = mapper;
    }

    public static String season(Instant at) {
        YearMonth ym = YearMonth.from(at.atZone(MOROCCO));
        return ym.toString();
    }

    @Transactional
    public void award(UUID userId, String sectionId, String name, int pts, String reason, String sourceId) {
        if (pts <= 0) return;
        if (sourceId != null && points.existsByUserIdAndReasonAndSourceId(userId, reason, sourceId)) return; // idempotent
        PointsEntity p = new PointsEntity();
        p.userId = userId;
        p.sectionId = sectionId;
        p.userName = name;
        p.points = pts;
        p.reason = reason;
        p.sourceId = sourceId;
        p.season = season(Instant.now());
        points.save(p);
    }

    // --- Quiz -------------------------------------------------------------------------------

    @Transactional
    public Map<String, Object> quizToday(CurrentUser u) {
        LocalDate day = LocalDate.now(MOROCCO);
        QuizSessionEntity s = sessions.findByUserIdAndDay(u.id(), day).orElseGet(() -> {
            List<QuestionEntity> all = new ArrayList<>(questions.findAll());
            Collections.shuffle(all, new Random(day.toEpochDay())); // mêmes questions pour tous le même jour
            QuizSessionEntity n = new QuizSessionEntity();
            n.userId = u.id();
            n.day = day;
            n.questionIds = String.join(",", all.stream().limit(Scoring.QUIZ_QUESTIONS).map(q -> q.id.toString()).toList());
            n.currentStartedAt = Instant.now();
            return sessions.save(n);
        });
        List<Map<String, Object>> qs = new ArrayList<>();
        for (String id : s.questionIds.split(",")) {
            questions.findById(UUID.fromString(id)).ifPresent(q -> qs.add(Map.of("id", q.id, "text", q.text, "choices", read(q.choicesJson), "category", q.category)));
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("sessionId", s.id);
        out.put("questions", qs); // les bonnes réponses ne sont jamais envoyées avant la réponse
        out.put("alreadyPlayed", s.finished);
        out.put("score", s.finished ? s.correct : null);
        return out;
    }

    @Transactional
    public Map<String, Object> answer(CurrentUser u, UUID sessionId, UUID questionId, Integer choice, long clientElapsedMs) {
        QuizSessionEntity s = sessions.findById(sessionId).filter(x -> x.userId.equals(u.id())).orElseThrow(() -> BusinessException.notFound("Partie introuvable."));
        if (s.finished) throw BusinessException.badRequest("already_played", "Une partie par jour.");
        Set<String> answered = new HashSet<>(s.answeredIds.isEmpty() ? List.of() : List.of(s.answeredIds.split(",")));
        if (answered.contains(questionId.toString())) throw BusinessException.badRequest("already_answered", "Question déjà répondue.");
        if (!Arrays.asList(s.questionIds.split(",")).contains(questionId.toString())) throw BusinessException.badRequest("invalid", "Question inconnue.");
        QuestionEntity q = questions.findById(questionId).orElseThrow();
        // Délai mesuré côté serveur : on ne fait pas confiance au chronomètre du client
        long serverElapsed = s.currentStartedAt == null ? clientElapsedMs : Duration.between(s.currentStartedAt, Instant.now()).toMillis();
        boolean correct = choice != null && Scoring.inTime(Math.max(serverElapsed - 2000, clientElapsedMs)) && choice == q.correctIndex;
        if (correct) s.correct++;
        answered.add(questionId.toString());
        s.answeredIds = String.join(",", answered);
        s.currentStartedAt = Instant.now();
        boolean done = answered.size() >= s.questionIds.split(",").length;
        Integer total = null;
        if (done) {
            s.finished = true;
            total = Scoring.quiz(s.correct);
            award(u.id(), u.sectionId(), null, total, "quiz", s.id.toString());
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("correct", correct);
        out.put("correctIndex", q.correctIndex);
        out.put("explanation", q.explanation == null ? "" : q.explanation);
        out.put("done", done);
        out.put("totalPoints", total);
        return out;
    }

    // --- Adji -----------------------------------------------------------------------------

    @Transactional
    public Map<String, Object> startAdji(CurrentUser u, UUID opponent, String opponentName) {
        AdjiGameEntity g = new AdjiGameEntity();
        g.player0 = u.id();
        g.player1 = opponent;
        g.opponentName = opponentName;
        g.stateJson = write(AdjiEngine.initial(0));
        games.save(g);
        return view(g);
    }

    @Transactional
    public Map<String, Object> play(CurrentUser u, UUID gameId, int pit, boolean botOpponent) {
        AdjiGameEntity g = games.findById(gameId).filter(x -> x.player0.equals(u.id()) || x.player1.equals(u.id())).orElseThrow(() -> BusinessException.notFound("Partie introuvable."));
        AdjiEngine.State s = readState(g.stateJson);
        int me = g.player0.equals(u.id()) ? 0 : 1;
        if (s.toMove() != me) throw BusinessException.badRequest("not_your_turn", "Ce n’est pas votre tour.");
        try {
            s = AdjiEngine.play(s, pit);
        } catch (IllegalArgumentException e) {
            throw BusinessException.badRequest("illegal_move", "Coup impossible : choisissez une case de votre camp qui contient des graines (et nourrissez l’adversaire s’il n’en a plus).");
        }
        while (botOpponent && !s.finished() && s.toMove() != me) s = AdjiEngine.play(s, AdjiEngine.greedy(s));
        g.stateJson = write(s);
        if (s.finished() && !g.finished) {
            g.finished = true;
            long today = games.finishedBetweenSince(g.player0, g.player1, LocalDate.now(MOROCCO).atStartOfDay(MOROCCO).toInstant());
            String result = s.winner() == -1 ? "draw" : s.winner() == me ? "win" : "loss";
            award(u.id(), u.sectionId(), null, Scoring.adji(result, (int) today), "adji", g.id.toString());
        }
        return view(g);
    }

    private Map<String, Object> view(AdjiGameEntity g) {
        AdjiEngine.State s = readState(g.stateJson);
        Map<String, Object> state = new LinkedHashMap<>();
        state.put("board", s.board());
        state.put("scores", s.scores());
        state.put("toMove", s.toMove());
        state.put("finished", s.finished());
        state.put("winner", s.winner() == null ? null : s.winner() == -1 ? "draw" : s.winner());
        state.put("moveCount", s.moveCount());
        return Map.of("id", g.id, "opponent", Map.of("id", g.player1, "fullName", g.opponentName == null ? "Adversaire" : g.opponentName), "me", 0, "state", state);
    }

    // --- Pronostics, classements ---------------------------------------------------------------

    public List<Map<String, Object>> matches(UUID userId) {
        return matches.findAll().stream().map(m -> {
            Map<String, Object> o = new LinkedHashMap<>();
            o.put("id", m.id);
            o.put("home", m.home);
            o.put("away", m.away);
            o.put("kickoff", m.kickoff);
            o.put("result", m.homeScore == null ? null : Map.of("home", m.homeScore, "away", m.awayScore));
            o.put("myPrediction", predictions.findByMatchIdAndUserId(m.id, userId).map(p -> Map.of("home", p.homeScore, "away", p.awayScore)).orElse(null));
            return o;
        }).toList();
    }

    @Transactional
    public void predict(UUID userId, UUID matchId, int home, int away) {
        MatchEntity m = matches.findById(matchId).orElseThrow(() -> BusinessException.notFound("Match introuvable."));
        if (!Instant.now().isBefore(m.kickoff)) throw BusinessException.badRequest("closed", "Les pronostics sont fermés au coup d’envoi.");
        if (home < 0 || away < 0 || home > 20 || away > 20) throw BusinessException.badRequest("invalid", "Score invalide.");
        PredictionEntity p = predictions.findByMatchIdAndUserId(matchId, userId).orElseGet(PredictionEntity::new);
        p.matchId = matchId;
        p.userId = userId;
        p.homeScore = home;
        p.awayScore = away;
        predictions.save(p);
    }

    /** Saisie du résultat par le responsable événementiel : attribution des points de pronostic. */
    @Transactional
    public void recordResult(CurrentUser u, UUID matchId, int home, int away) {
        if (!u.hasRole("events") && !u.hasRole("president")) throw BusinessException.forbidden("forbidden", "Réservé au responsable événementiel.");
        MatchEntity m = matches.findById(matchId).orElseThrow(() -> BusinessException.notFound("Match introuvable."));
        m.homeScore = home;
        m.awayScore = away;
        for (PredictionEntity p : predictions.findByMatchId(matchId)) {
            award(p.userId, null, null, Scoring.prediction(p.homeScore, p.awayScore, home, away), "prediction", matchId.toString());
        }
    }

    public List<Map<String, Object>> leaderboard(CurrentUser u, String scope) {
        List<Object[]> rows = points.leaderboard(season(Instant.now()));
        List<Map<String, Object>> out = new ArrayList<>();
        int rank = 0;
        for (Object[] r : rows) {
            if ("city".equals(scope) && !Objects.equals(r[2], u.sectionId())) continue;
            rank++;
            out.add(Map.of("rank", rank, "name", r[1] == null ? "Membre" : r[1], "city", r[2] == null ? "" : r[2], "points", ((Number) r[3]).longValue(), "isMe", u.id().equals(r[0])));
        }
        return out;
    }

    public List<Scoring.CityRank> cityCup(Map<String, Long> upToDateMembers, Map<String, String> names) {
        List<Scoring.CityTally> tallies = new ArrayList<>();
        Map<String, Long> raw = new HashMap<>();
        for (Object[] r : points.bySection(season(Instant.now()))) if (r[0] != null) raw.put((String) r[0], ((Number) r[1]).longValue());
        names.forEach((id, name) -> tallies.add(new Scoring.CityTally(id, name, raw.getOrDefault(id, 0L), upToDateMembers.getOrDefault(id, 0L))));
        return Scoring.cityCup(tallies);
    }

    public Map<String, Object> myPoints(CurrentUser u) {
        String season = season(Instant.now());
        List<PointsEntity> mine = points.findByUserId(u.id());
        long seasonPts = mine.stream().filter(p -> p.season.equals(season)).mapToLong(p -> p.points).sum();
        long total = mine.stream().mapToLong(p -> p.points).sum();
        Integer cityRank = leaderboard(u, "city").stream().filter(r -> Boolean.TRUE.equals(r.get("isMe"))).map(r -> (Integer) r.get("rank")).findFirst().orElse(null);
        Map<String, Object> out = new HashMap<>();
        out.put("seasonPoints", seasonPts);
        out.put("totalPoints", total);
        out.put("cityRank", cityRank);
        out.put("badges", List.of());
        return out;
    }

    private Object read(String json) {
        try { return mapper.readValue(json, List.class); } catch (Exception e) { return List.of(); }
    }

    private String write(Object o) {
        try { return mapper.writeValueAsString(o); } catch (Exception e) { throw new IllegalStateException(e); }
    }

    private AdjiEngine.State readState(String json) {
        try { return mapper.readValue(json, AdjiEngine.State.class); } catch (Exception e) { throw new IllegalStateException(e); }
    }
}
