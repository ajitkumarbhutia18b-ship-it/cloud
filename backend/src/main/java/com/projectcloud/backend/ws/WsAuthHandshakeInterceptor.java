package com.projectcloud.backend.ws;

import com.projectcloud.backend.repo.UserRepository;
import com.projectcloud.backend.security.JwtService;
import com.projectcloud.backend.security.UserPrincipal;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.http.server.ServletServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.server.HandshakeInterceptor;

@Component
public class WsAuthHandshakeInterceptor implements HandshakeInterceptor {
  public static final String ATTR_PRINCIPAL = "principal";
  public static final String ATTR_ROOM = "room";

  private final JwtService jwtService;
  private final UserRepository userRepository;

  public WsAuthHandshakeInterceptor(JwtService jwtService, UserRepository userRepository) {
    this.jwtService = jwtService;
    this.userRepository = userRepository;
  }

  @Override
  public boolean beforeHandshake(
      ServerHttpRequest request,
      ServerHttpResponse response,
      WebSocketHandler wsHandler,
      Map<String, Object> attributes)
      throws Exception {

    if (!(request instanceof ServletServerHttpRequest servletRequest)) {
      return false;
    }

    HttpServletRequest r = servletRequest.getServletRequest();
    String token = r.getParameter("token");
    String room = r.getParameter("room");

    if (token == null || token.isBlank() || room == null || room.isBlank()) {
      return false;
    }

    UserPrincipal principal;
    try {
      principal = jwtService.parsePrincipal(token);
    } catch (Exception e) {
      return false;
    }

    if (!userRepository.existsByIdAndUsername(principal.id(), principal.username())) {
      return false;
    }

    attributes.put(ATTR_PRINCIPAL, principal);
    attributes.put(ATTR_ROOM, room.trim());
    return true;
  }

  @Override
  public void afterHandshake(
      ServerHttpRequest request,
      ServerHttpResponse response,
      WebSocketHandler wsHandler,
      Exception exception) {
    // no-op
  }
}