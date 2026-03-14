package com.projectcloud.backend.security;

import com.projectcloud.backend.config.AppProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jws;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import io.jsonwebtoken.security.Keys;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.stereotype.Service;

@Service
public class JwtService {
  private final AppProperties props;
  private final SecretKey key;

  public JwtService(AppProperties props) {
    this.props = props;
    var secretBytes = props.jwt().secret().getBytes(StandardCharsets.UTF_8);
    if (secretBytes.length < 32) {
      throw new IllegalStateException("APP_JWT_SECRET must be at least 32 characters");
    }
    this.key = Keys.hmacShaKeyFor(secretBytes);
  }

  public String createToken(UUID userId, String username) {
    Instant now = Instant.now();
    Instant exp = now.plusSeconds(props.jwt().ttlSeconds());
    return Jwts.builder()
        .issuer(props.jwt().issuer())
        .subject(username)
        .issuedAt(Date.from(now))
        .expiration(Date.from(exp))
        .claim("uid", userId.toString())
        .signWith(key, SignatureAlgorithm.HS256)
        .compact();
  }

  public UserPrincipal parsePrincipal(String token) {
    Jws<Claims> jws = Jwts.parser().verifyWith(key).build().parseSignedClaims(token);
    Claims claims = jws.getPayload();
    String username = claims.getSubject();
    String uid = claims.get("uid", String.class);
    return new UserPrincipal(UUID.fromString(uid), username);
  }
}