package com.projectcloud.backend.ws;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {
  private final RoomWebSocketHandler roomWebSocketHandler;
  private final WsAuthHandshakeInterceptor authInterceptor;

  public WebSocketConfig(
      RoomWebSocketHandler roomWebSocketHandler, WsAuthHandshakeInterceptor authInterceptor) {
    this.roomWebSocketHandler = roomWebSocketHandler;
    this.authInterceptor = authInterceptor;
  }

  @Override
  public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
    registry
        .addHandler(roomWebSocketHandler, "/ws")
        .addInterceptors(authInterceptor)
        .setAllowedOriginPatterns("*");
  }
}