package ma.asebem.games.infrastructure;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

public final class Entities {
    private Entities() {}

    /** Grand livre des points : chaque gain est une ligne (source, motif, saison), jamais modifiée. */
    @Entity(name = "PointsEntity") @Table(name = "points_ledger")
    public static class PointsEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(name = "section_id") public String sectionId;
        @Column(name = "user_name") public String userName;
        @Column(nullable = false) public int points;
        @Column(nullable = false) public String reason;
        @Column(name = "source_id") public String sourceId;
        @Column(nullable = false) public String season;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    }

    @Entity(name = "QuestionEntity") @Table(name = "quiz_question")
    public static class QuestionEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(nullable = false) public String text;
        @Column(name = "choices_json", nullable = false, columnDefinition = "text") public String choicesJson;
        @Column(name = "correct_index", nullable = false) public int correctIndex;
        @Column(nullable = false) public String category;
        public String explanation;
    }

    @Entity(name = "QuizSessionEntity") @Table(name = "quiz_session", uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "day"}))
    public static class QuizSessionEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(nullable = false) public LocalDate day;
        @Column(name = "question_ids", nullable = false, columnDefinition = "text") public String questionIds;
        @Column(name = "answered_ids", nullable = false, columnDefinition = "text") public String answeredIds = "";
        public int correct;
        public boolean finished;
        @Column(name = "current_started_at") public Instant currentStartedAt;
    }

    @Entity(name = "AdjiGameEntity") @Table(name = "adji_game")
    public static class AdjiGameEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "player0", nullable = false) public UUID player0;
        @Column(name = "player1", nullable = false) public UUID player1;
        @Column(name = "opponent_name") public String opponentName;
        @Column(name = "state_json", nullable = false, columnDefinition = "text") public String stateJson;
        public boolean finished;
        @Column(name = "created_at", nullable = false) public Instant createdAt = Instant.now();
    }

    @Entity(name = "MatchEntity") @Table(name = "football_match")
    public static class MatchEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(nullable = false) public String home;
        @Column(nullable = false) public String away;
        @Column(nullable = false) public Instant kickoff;
        @Column(name = "home_score") public Integer homeScore;
        @Column(name = "away_score") public Integer awayScore;
    }

    @Entity(name = "PredictionEntity") @Table(name = "prediction", uniqueConstraints = @UniqueConstraint(columnNames = {"match_id", "user_id"}))
    public static class PredictionEntity {
        @Id public UUID id = UUID.randomUUID();
        @Column(name = "match_id", nullable = false) public UUID matchId;
        @Column(name = "user_id", nullable = false) public UUID userId;
        @Column(name = "home_score", nullable = false) public int homeScore;
        @Column(name = "away_score", nullable = false) public int awayScore;
    }
}
