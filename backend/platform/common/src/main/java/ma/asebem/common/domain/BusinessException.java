package ma.asebem.common.domain;

/** Violation d'une règle métier : traduite en réponse HTTP {"code","message"} par la couche web. */
public class BusinessException extends RuntimeException {
    private final String code;
    private final int status;
    private final Integer retryAfterSeconds;

    public BusinessException(String code, String message, int status) {
        this(code, message, status, null);
    }

    public BusinessException(String code, String message, int status, Integer retryAfterSeconds) {
        super(message);
        this.code = code;
        this.status = status;
        this.retryAfterSeconds = retryAfterSeconds;
    }

    public static BusinessException badRequest(String code, String message) {
        return new BusinessException(code, message, 400);
    }

    public static BusinessException forbidden(String code, String message) {
        return new BusinessException(code, message, 403);
    }

    public static BusinessException notFound(String message) {
        return new BusinessException("not_found", message, 404);
    }

    public static BusinessException tooMany(String code, String message, int retryAfter) {
        return new BusinessException(code, message, 429, retryAfter);
    }

    public String code() {
        return code;
    }

    public int status() {
        return status;
    }

    public Integer retryAfterSeconds() {
        return retryAfterSeconds;
    }
}
