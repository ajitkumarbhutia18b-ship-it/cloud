package com.projectcloud.backend.repo;

import com.projectcloud.backend.model.User;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UserRepository extends JpaRepository<User, UUID> {
  Optional<User> findByUsername(String username);

  boolean existsByIdAndUsername(UUID id, String username);

  boolean existsByUsername(String username);
}