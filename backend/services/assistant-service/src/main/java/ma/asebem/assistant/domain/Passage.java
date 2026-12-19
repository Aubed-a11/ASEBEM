package ma.asebem.assistant.domain;

import java.util.UUID;

public record Passage(UUID documentId, String title, String text, double score) {}
