package com.projectcloud.backend.web;

import com.projectcloud.backend.service.AuthService;
import com.projectcloud.backend.web.dto.AuthResponse;
import com.projectcloud.backend.web.dto.LoginRequest;
import com.projectcloud.backend.web.dto.RegisterRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
  private final AuthService authService;

  public AuthController(AuthService authService) {
    this.authService = authService;
  }

  @PostMapping("/register")
  public AuthResponse register(@Valid @RequestBody RegisterRequest req) {
    String token = authService.register(req.username().trim(), req.password(), req.accessCode());
    return new AuthResponse(token);
  }

  @PostMapping("/login")
  public AuthResponse login(@Valid @RequestBody LoginRequest req) {
    String token = authService.login(req.username().trim(), req.password());
    return new AuthResponse(token);
  }
}