package com.projectcloud.backend.service;

import com.projectcloud.backend.config.AppProperties;
import com.projectcloud.backend.model.User;
import com.projectcloud.backend.repo.UserRepository;
import com.projectcloud.backend.security.JwtService;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

@Service
public class AuthService {
  private final UserRepository userRepository;
  private final PasswordEncoder passwordEncoder;
  private final JwtService jwtService;
  private final AppProperties props;

  public AuthService(
      UserRepository userRepository,
      PasswordEncoder passwordEncoder,
      JwtService jwtService,
      AppProperties props) {
    this.userRepository = userRepository;
    this.passwordEncoder = passwordEncoder;
    this.jwtService = jwtService;
    this.props = props;
  }

  public String register(String username, String password, String accessCode) {
    String configured = props.registration().accessCode();
    if (configured == null || configured.isBlank()) {
      throw new AppException(HttpStatus.FORBIDDEN, "Registration is disabled");
    }
    if (accessCode == null || !configured.equals(accessCode)) {
      throw new AppException(HttpStatus.FORBIDDEN, "Invalid access code");
    }
    if (userRepository.existsByUsername(username)) {
      throw new AppException(HttpStatus.CONFLICT, "Username already exists");
    }

    User user = new User();
    user.setId(UUID.randomUUID());
    user.setUsername(username);
    user.setPasswordHash(passwordEncoder.encode(password));
    user.setCreatedAt(OffsetDateTime.now());
    userRepository.save(user);

    return jwtService.createToken(user.getId(), user.getUsername());
  }

  public String login(String username, String password) {
    User user =
        userRepository
            .findByUsername(username)
            .orElseThrow(() -> new AppException(HttpStatus.UNAUTHORIZED, "Invalid credentials"));
    if (!passwordEncoder.matches(password, user.getPasswordHash())) {
      throw new AppException(HttpStatus.UNAUTHORIZED, "Invalid credentials");
    }
    return jwtService.createToken(user.getId(), user.getUsername());
  }
}