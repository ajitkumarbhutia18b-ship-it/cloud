package com.projectcloud.backend.repo;

import com.projectcloud.backend.model.StoredFile;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface StoredFileRepository extends JpaRepository<StoredFile, UUID> {
  List<StoredFile> findByOwnerIdOrderByCreatedAtDesc(UUID ownerId);

  Optional<StoredFile> findByIdAndOwnerId(UUID id, UUID ownerId);
}