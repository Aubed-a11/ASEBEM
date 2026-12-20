package ma.asebem.notification;

import io.micrometer.core.instrument.MeterRegistry;
import java.util.Map;
import ma.asebem.notification.application.SenderFactory;
import ma.asebem.notification.domain.Notification;
import ma.asebem.notification.application.NotificationSender;
import ma.asebem.notification.infrastructure.DeviceTokens.DeviceTokenRepository;
import ma.asebem.notification.infrastructure.EmailSender;
import ma.asebem.notification.infrastructure.FcmPushSender;
import ma.asebem.notification.infrastructure.PushSender;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.persistence.autoconfigure.EntityScan;
import org.springframework.context.annotation.Bean;
import org.springframework.data.jpa.repository.config.EnableJpaRepositories;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.listener.DeadLetterPublishingRecoverer;
import org.springframework.kafka.listener.DefaultErrorHandler;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.util.backoff.FixedBackOff;

@SpringBootApplication(scanBasePackages = "ma.asebem")
@EntityScan("ma.asebem")
@EnableJpaRepositories(basePackages = "ma.asebem", considerNestedRepositories = true)
public class NotificationServiceApplication {
    public static void main(String[] args) {
        SpringApplication.run(NotificationServiceApplication.class, args);
    }

    /** Push réel par Firebase dès que le compte de service est fourni, journal sinon. */
    @Bean
    SenderFactory senderFactory(JavaMailSender mail, @Value("${asebem.mail.from:ne-pas-repondre@asebem.ma}") String from, MeterRegistry metrics,
                                DeviceTokenRepository tokens, @Value("${asebem.fcm.project-id:}") String fcmProject,
                                @Value("${asebem.fcm.service-account-json:}") String fcmAccount) {
        NotificationSender push = fcmProject.isBlank() || fcmAccount.isBlank()
            ? new PushSender(metrics)
            : FcmPushSender.fromServiceAccount(fcmProject, fcmAccount, tokens, false, metrics);
        return new SenderFactory(Map.of(
            Notification.Channel.EMAIL, new EmailSender(mail, from, metrics),
            Notification.Channel.PUSH, push));
    }

    /** 3 tentatives espacées d'une seconde, puis publication dans le sujet .DLT. */
    @Bean
    DefaultErrorHandler kafkaErrorHandler(KafkaTemplate<Object, Object> template) {
        return new DefaultErrorHandler(new DeadLetterPublishingRecoverer(template), new FixedBackOff(1000L, 3));
    }
}
