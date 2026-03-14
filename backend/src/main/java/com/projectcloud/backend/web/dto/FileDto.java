package com.projectcloud.backend.web.dto;

import com.projectcloud.backend.model.StoredFile;
import java.time.OffsetDateTime;
import java.util.UUID;

public record FileDto(
    UUID id,
    String name,
    String contentType,
    long sizeBytes,
    OffsetDateTime createdAt) {
  public static FileDto from(StoredFile f) {
    return new FileDto(
        f.getId(), f.getOriginalName(), f.getContentType(), f.getSizeBytes(), f.getCreatedAt());
  }
}