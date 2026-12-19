package ma.asebem.common.web;

import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;
import java.util.Map;

/** Format d'erreur imposé par le cahier (§15) : {"code","message","fields"}. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ApiError(String code, String message, Map<String, List<String>> fields) {
    public static ApiError of(String code, String message) {
        return new ApiError(code, message, null);
    }
}
