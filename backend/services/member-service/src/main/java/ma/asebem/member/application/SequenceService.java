package ma.asebem.member.application;

import ma.asebem.member.infrastructure.persistence.Repositories.SequenceRepository;
import ma.asebem.member.infrastructure.persistence.SequenceEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** Compteurs sans trou protégés par un verrou pessimiste (matricules, reçus). */
@Service
public class SequenceService {
    private final SequenceRepository repository;

    public SequenceService(SequenceRepository repository) {
        this.repository = repository;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public long next(String name) {
        SequenceEntity s = repository.lock(name).orElseGet(() -> repository.saveAndFlush(new SequenceEntity(name, 0)));
        return s.next();
    }
}
