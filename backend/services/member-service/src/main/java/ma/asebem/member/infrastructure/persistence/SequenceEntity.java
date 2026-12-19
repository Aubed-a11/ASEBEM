package ma.asebem.member.infrastructure.persistence;

import jakarta.persistence.*;

/** Compteurs sans trou (matricules par année, reçus par année), verrouillés en écriture. */
@Entity
@Table(name = "sequence_counter")
public class SequenceEntity {
    @Id private String name;
    @Column(name = "current_value", nullable = false) private long currentValue;

    protected SequenceEntity() {}

    public SequenceEntity(String name, long start) {
        this.name = name;
        this.currentValue = start;
    }

    public long next() { return ++currentValue; }
    public String getName() { return name; }
}
