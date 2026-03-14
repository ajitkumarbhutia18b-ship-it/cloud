package com.projectcloud.backend.service;

import com.projectcloud.backend.config.AppProperties;
import com.projectcloud.backend.model.StoredFile;
import com.projectcloud.backend.repo.StoredFileRepository;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class FileStorageService {
  private final AppProperties props;
  private final StoredFileRepository storedFileRepository;

  public FileStorageService(AppProperties props, StoredFileRepository storedFileRepository) {
    this.props = props;
    this.storedFileRepository = storedFileRepository;
  }

  public StoredFile store(UUID ownerId, MultipartFile file) {
    if (file == null || file.isEmpty()) {
      throw new AppException(HttpStatus.BAD_REQUEST, "File is required");
    }
    String originalName = file.getOriginalFilename();
    if (originalName == null || originalName.isBlank()) {
      originalName = "upload";
    }
    originalName = sanitizeFilename(originalName);

    UUID id = UUID.randomUUID();
    String storageName = UUID.randomUUID().toString();
    Path ownerDir = ownerDir(ownerId);
    Path target = ownerDir.resolve(storageName);

    try {
      Files.createDirectories(ownerDir);
      try (var in = file.getInputStream()) {
        Files.copy(in, target);
      }
    } catch (IOException e) {
      throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to store file");
    }

    StoredFile stored = new StoredFile();
    stored.setId(id);
    stored.setOwnerId(ownerId);
    stored.setOriginalName(originalName);
    stored.setStorageName(storageName);
    stored.setContentType(file.getContentType());
    stored.setSizeBytes(file.getSize());
    stored.setCreatedAt(OffsetDateTime.now());
    return storedFileRepository.save(stored);
  }

  public List<StoredFile> list(UUID ownerId) {
    return storedFileRepository.findByOwnerIdOrderByCreatedAtDesc(ownerId);
  }

  public Path resolvePath(UUID ownerId, StoredFile storedFile) {
    Path root = props.storage().root().toAbsolutePath().normalize();
    Path ownerDir = root.resolve(ownerId.toString());
    Path path = ownerDir.resolve(storedFile.getStorageName()).normalize();
    if (!path.startsWith(ownerDir)) {
      throw new AppException(HttpStatus.BAD_REQUEST, "Invalid file path");
    }
    return path;
  }

  public StoredFile requireOwnedFile(UUID ownerId, UUID fileId) {
    return storedFileRepository
        .findByIdAndOwnerId(fileId, ownerId)
        .orElseThrow(() -> new AppException(HttpStatus.NOT_FOUND, "File not found"));
  }

  public void delete(UUID ownerId, UUID fileId) {
    StoredFile stored = requireOwnedFile(ownerId, fileId);
    Path path = resolvePath(ownerId, stored);
    try {
      Files.deleteIfExists(path);
    } catch (IOException e) {
      throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "Failed to delete file");
    }
    storedFileRepository.delete(stored);
  }

  private Path ownerDir(UUID ownerId) {
    return props.storage().root().toAbsolutePath().normalize().resolve(ownerId.toString());
  }

  private static String sanitizeFilename(String input) {
    String cleaned = input.replace('\\', '_').replace('/', '_');
    cleaned = cleaned.replaceAll("[\\r\\n]", "_");
    return cleaned.length() > 512 ? cleaned.substring(0, 512) : cleaned;
  }
}