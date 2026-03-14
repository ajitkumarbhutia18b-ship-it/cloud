package com.projectcloud.backend.ws;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.projectcloud.backend.rooms.RoomManager;
import com.projectcloud.backend.rooms.RoomState;
import com.projectcloud.backend.security.UserPrincipal;
import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;

@Component
public class RoomWebSocketHandler extends TextWebSocketHandler {
  private static final Duration INACTIVITY_TTL = Duration.ofMinutes(30);
  private static final int MAX_PARTICIPANTS = 2;

  private final RoomManager roomManager;
  private final ObjectMapper objectMapper;

  private final ConcurrentHashMap<String, WebSocketSession> sessionsById = new ConcurrentHashMap<>();

  public RoomWebSocketHandler(RoomManager roomManager, ObjectMapper objectMapper) {
    this.roomManager = roomManager;
    this.objectMapper = objectMapper;
  }

  @Override
  public void afterConnectionEstablished(WebSocketSession session) throws Exception {
    sessionsById.put(session.getId(), session);

    UserPrincipal principal = (UserPrincipal) session.getAttributes().get(WsAuthHandshakeInterceptor.ATTR_PRINCIPAL);
    String roomCode = (String) session.getAttributes().get(WsAuthHandshakeInterceptor.ATTR_ROOM);

    if (principal == null || roomCode == null || roomCode.isBlank()) {
      closeQuietly(session, CloseStatus.POLICY_VIOLATION.withReason("Missing auth"));
      sessionsById.remove(session.getId());
      return;
    }

    RoomState room = roomManager.get(roomCode).orElse(null);
    if (room == null) {
      sendError(session, "Room not found");
      closeQuietly(session, CloseStatus.POLICY_VIOLATION.withReason("Room not found"));
      sessionsById.remove(session.getId());
      return;
    }

    if (room.participantCount() >= MAX_PARTICIPANTS) {
      sendError(session, "Room is full");
      closeQuietly(session, CloseStatus.POLICY_VIOLATION.withReason("Room is full"));
      sessionsById.remove(session.getId());
      return;
    }

    room.addParticipant(session.getId(), principal.id(), principal.username());

    List<RoomState.Participant> peers = room.otherParticipants(session.getId());

    ObjectNode joined = objectMapper.createObjectNode();
    joined.put("type", "joined");
    joined.put("room", room.code());
    joined.set("you", participantToJson(room.getParticipant(session.getId())));
    joined.set("peers", participantsToJson(peers));
    joined.put("ttlSeconds", INACTIVITY_TTL.toSeconds());
    send(session, joined);

    ObjectNode peerJoined = objectMapper.createObjectNode();
    peerJoined.put("type", "peer-joined");
    peerJoined.put("room", room.code());
    peerJoined.set("peer", participantToJson(room.getParticipant(session.getId())));
    broadcastToRoom(room, peerJoined, session.getId());
  }

  @Override
  protected void handleTextMessage(WebSocketSession session, TextMessage message) throws Exception {
    UserPrincipal principal = (UserPrincipal) session.getAttributes().get(WsAuthHandshakeInterceptor.ATTR_PRINCIPAL);
    String roomCode = (String) session.getAttributes().get(WsAuthHandshakeInterceptor.ATTR_ROOM);
    if (principal == null || roomCode == null) {
      return;
    }

    RoomState room = roomManager.get(roomCode).orElse(null);
    if (room == null) {
      sendError(session, "Room not found");
      closeQuietly(session, CloseStatus.POLICY_VIOLATION.withReason("Room not found"));
      return;
    }

    room.touch();

    JsonNode node;
    try {
      node = objectMapper.readTree(message.getPayload());
    } catch (Exception e) {
      sendError(session, "Invalid message");
      return;
    }

    String type = node.path("type").asText("").trim();
    if (type.isEmpty()) {
      sendError(session, "Missing type");
      return;
    }

    if ("ping".equals(type)) {
      ObjectNode pong = objectMapper.createObjectNode();
      pong.put("type", "pong");
      send(session, pong);
      return;
    }

    if ("leave".equals(type)) {
      closeQuietly(session, CloseStatus.NORMAL);
      return;
    }

    if ("chat".equals(type)) {
      String text = node.path("text").asText("");
      if (text.isBlank()) return;

      ObjectNode out = objectMapper.createObjectNode();
      out.put("type", "chat");
      out.put("room", room.code());
      out.set("from", principalToJson(principal));
      out.put("text", text);
      broadcastToRoom(room, out, session.getId());
      return;
    }

    if ("offer".equals(type) || "answer".equals(type) || "ice".equals(type)) {
      ObjectNode out = objectMapper.createObjectNode();
      out.put("type", type);
      out.put("room", room.code());
      out.set("from", principalToJson(principal));

      if ("ice".equals(type)) {
        out.set("candidate", node.get("candidate"));
      } else {
        out.set("sdp", node.get("sdp"));
      }

      broadcastToRoom(room, out, session.getId());
      return;
    }

    sendError(session, "Unsupported type: " + type);
  }

  @Override
  public void afterConnectionClosed(WebSocketSession session, CloseStatus status) throws Exception {
    sessionsById.remove(session.getId());

    String roomCode = (String) session.getAttributes().get(WsAuthHandshakeInterceptor.ATTR_ROOM);
    if (roomCode == null) return;

    RoomState room = roomManager.get(roomCode).orElse(null);
    if (room == null) return;

    RoomState.Participant removed = room.removeParticipant(session.getId());
    if (removed == null) return;

    ObjectNode peerLeft = objectMapper.createObjectNode();
    peerLeft.put("type", "peer-left");
    peerLeft.put("room", room.code());
    peerLeft.set("peer", participantToJson(removed));
    broadcastToRoom(room, peerLeft, session.getId());
  }

  @Scheduled(fixedDelayString = "60000")
  public void cleanupInactiveRooms() {
    long now = System.currentTimeMillis();
    for (RoomState room : roomManager.allRooms()) {
      long age = now - room.lastActivityMillis();
      if (age < INACTIVITY_TTL.toMillis()) continue;

      // Expire and close any remaining sessions.
      RoomState removed = roomManager.remove(room.code());
      if (removed == null) continue;

      ObjectNode expired = objectMapper.createObjectNode();
      expired.put("type", "room-expired");
      expired.put("room", room.code());
      expired.put("reason", "Inactive for 30 minutes");

      for (RoomState.Participant p : removed.participantsSnapshot()) {
        WebSocketSession s = sessionsById.get(p.sessionId());
        if (s != null && s.isOpen()) {
          try {
            send(s, expired);
          } catch (Exception ignored) {
          }
          closeQuietly(s, CloseStatus.GOING_AWAY.withReason("Room expired"));
        }
      }
    }
  }

  private void broadcastToRoom(RoomState room, ObjectNode message, String excludeSessionId) {
    for (RoomState.Participant p : room.participantsSnapshot()) {
      if (excludeSessionId != null && excludeSessionId.equals(p.sessionId())) continue;
      WebSocketSession s = sessionsById.get(p.sessionId());
      if (s == null || !s.isOpen()) continue;
      try {
        send(s, message);
      } catch (Exception ignored) {
      }
    }
  }

  private void sendError(WebSocketSession session, String msg) {
    ObjectNode err = objectMapper.createObjectNode();
    err.put("type", "error");
    err.put("error", msg);
    try {
      send(session, err);
    } catch (Exception ignored) {
    }
  }

  private void send(WebSocketSession session, ObjectNode node) throws IOException {
    String json = objectMapper.writeValueAsString(node);
    synchronized (session) {
      if (session.isOpen()) {
        session.sendMessage(new TextMessage(json));
      }
    }
  }

  private void closeQuietly(WebSocketSession session, CloseStatus status) {
    try {
      synchronized (session) {
        if (session.isOpen()) session.close(status);
      }
    } catch (Exception ignored) {
    }
  }
  private JsonNode participantsToJson(List<RoomState.Participant> participants) {
    var arr = objectMapper.createArrayNode();
    for (RoomState.Participant p : participants) {
      arr.add(participantToJson(p));
    }
    return arr;
  }
  private ObjectNode participantToJson(RoomState.Participant p) {
    ObjectNode o = objectMapper.createObjectNode();
    o.put("id", p.userId().toString());
    o.put("username", p.username());
    return o;
  }

  private ObjectNode principalToJson(UserPrincipal p) {
    ObjectNode o = objectMapper.createObjectNode();
    o.put("id", p.id().toString());
    o.put("username", p.username());
    return o;
  }
}