package ma.asebem.games.infrastructure;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import ma.asebem.games.infrastructure.Entities.*;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public final class Repos {
    private Repos() {}

    public interface PointsRepository extends JpaRepository<PointsEntity, UUID> {
        List<PointsEntity> findByUserId(UUID userId);
        boolean existsByUserIdAndReasonAndSourceId(UUID userId, String reason, String sourceId);
        @Query("select p.userId, max(p.userName), max(p.sectionId), sum(p.points) from PointsEntity p where p.season = ?1 group by p.userId order by sum(p.points) desc")
        List<Object[]> leaderboard(String season);
        @Query("select p.sectionId, sum(p.points) from PointsEntity p where p.season = ?1 group by p.sectionId")
        List<Object[]> bySection(String season);
    }

    public interface QuestionRepository extends JpaRepository<QuestionEntity, UUID> {}

    public interface QuizSessionRepository extends JpaRepository<QuizSessionEntity, UUID> {
        Optional<QuizSessionEntity> findByUserIdAndDay(UUID userId, LocalDate day);
    }

    public interface AdjiGameRepository extends JpaRepository<AdjiGameEntity, UUID> {
        @Query("select count(g) from AdjiGameEntity g where g.finished = true and g.createdAt > ?3 and ((g.player0 = ?1 and g.player1 = ?2) or (g.player0 = ?2 and g.player1 = ?1))")
        long finishedBetweenSince(UUID a, UUID b, Instant since);
    }

    public interface MatchRepository extends JpaRepository<MatchEntity, UUID> {}

    public interface PredictionRepository extends JpaRepository<PredictionEntity, UUID> {
        Optional<PredictionEntity> findByMatchIdAndUserId(UUID matchId, UUID userId);
        List<PredictionEntity> findByMatchId(UUID matchId);
    }
}
