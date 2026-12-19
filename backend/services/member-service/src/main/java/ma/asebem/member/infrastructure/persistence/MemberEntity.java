package ma.asebem.member.infrastructure.persistence;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;
import ma.asebem.common.domain.MemberStatus;

@Entity
@Table(name = "member")
public class MemberEntity {
    @Id private UUID id;
    @Column(name = "user_id", nullable = false, unique = true) private UUID userId;
    @Column(unique = true) private String matricule;
    @Column(nullable = false) private String email;
    @Column(name = "first_name", nullable = false) private String firstName;
    @Column(name = "last_name", nullable = false) private String lastName;
    private String phone;
    @Column(name = "section_id", nullable = false) private String sectionId;
    private String city;
    private String school;
    private String field;
    @Column(name = "arrival_date") private LocalDate arrivalDate;
    @Enumerated(EnumType.STRING) @Column(nullable = false) private MemberStatus status = MemberStatus.CREATED;
    @Column(name = "adhesion_paid_at") private Instant adhesionPaidAt;
    @Column(name = "adhesion_waived") private boolean adhesionWaived;
    private boolean suspended;
    @Column(name = "struck_off") private boolean struckOff;
    @Column(name = "privacy_json", columnDefinition = "text") private String privacyJson = "{}";
    @Column(name = "created_at", nullable = false) private Instant createdAt = Instant.now();
    @Version private long version;

    protected MemberEntity() {}

    public MemberEntity(UUID userId, String email, String firstName, String lastName, String phone, String sectionId, String city, String school, String field, LocalDate arrivalDate) {
        this.id = UUID.randomUUID();
        this.userId = userId;
        this.email = email;
        this.firstName = firstName;
        this.lastName = lastName;
        this.phone = phone;
        this.sectionId = sectionId;
        this.city = city;
        this.school = school;
        this.field = field;
        this.arrivalDate = arrivalDate;
    }

    public boolean adhesionSettled() { return adhesionPaidAt != null || adhesionWaived; }
    public void settleAdhesion(Instant at) { this.adhesionPaidAt = at; }
    public void assignMatricule(String m) {
        if (this.matricule != null) throw new IllegalStateException("Matricule déjà attribué, jamais réattribué");
        this.matricule = m;
    }

    public UUID getId() { return id; }
    public UUID getUserId() { return userId; }
    public String getMatricule() { return matricule; }
    public String getEmail() { return email; }
    public String getFirstName() { return firstName; }
    public String getLastName() { return lastName; }
    public String getFullName() { return firstName + " " + lastName; }
    public String getPhone() { return phone; }
    public String getSectionId() { return sectionId; }
    public String getCity() { return city; }
    public String getSchool() { return school; }
    public String getField() { return field; }
    public LocalDate getArrivalDate() { return arrivalDate; }
    public MemberStatus getStatus() { return status; }
    public void setStatus(MemberStatus status) { this.status = status; }
    public boolean isSuspended() { return suspended; }
    public void setSuspended(boolean s) { this.suspended = s; }
    public boolean isStruckOff() { return struckOff; }
    public void setStruckOff(boolean s) { this.struckOff = s; }
    public String getPrivacyJson() { return privacyJson; }
    public void setPrivacyJson(String json) { this.privacyJson = json; }
    public void moveTo(String sectionId, String city) { this.sectionId = sectionId; this.city = city; }
    public void setPhone(String phone) { this.phone = phone; }
    public void setSchool(String school) { this.school = school; }
    public void setField(String field) { this.field = field; }
}
