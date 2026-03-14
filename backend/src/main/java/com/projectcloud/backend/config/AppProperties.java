package com.projectcloud.backend.config;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.nio.file.Path;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "app")
public record AppProperties(
    @NotNull Jwt jwt,
    @NotNull Registration registration,
    @NotNull Storage storage,
    @NotNull Cors cors) {

  public record Jwt(@NotBlank String secret, @NotBlank String issuer, @Min(60) long ttlSeconds) {}

  public record Registration(String accessCode) {}

  public record Storage(@NotNull Path root) {}

  public record Cors(@NotBlank String allowedOrigins) {}
}