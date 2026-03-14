package com.projectcloud.backend.rooms;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

public class RoomState {
  private final String code;
  private final Instant createdAt;
  private final UUID createdByUserId;
  private final String createdByUsername;
  private final AtomicLong lastActivityMillis;

  // key = websocket session id
  private final ConcurrentHashMap<String, Participant> participants = new ConcurrentHashMap<>();

  public RoomState(String code, Instant createdAt, UUID createdByUserId, String createdByUsername) {
    this.code = code;
    this.createdAt = createdAt;
    this.createdByUserId = createdByUserId;
    this.createdByUsername = createdByUsername;
    this.lastActivityMillis = new AtomicLong(System.currentTimeMillis());
  }

  public String code() {
    return code;
  }

  public Instant createdAt() {
    return createdAt;
  }

  public UUID createdByUserId() {
    return createdByUserId;
  }

  public String createdByUsername() {
    return createdByUsername;
  }

  public void touch() {
    lastActivityMillis.set(System.currentTimeMillis());
  }

  public long lastActivityMillis() {
    return lastActivityMillis.get();
  }

  public int participantCount() {
    return participants.size();
  }

  public List<Participant> participantsSnapshot() {
    return new ArrayList<>(participants.values());
  }

  public Participant getParticipant(String sessionId) {
    return participants.get(sessionId);
  }

  public Participant addParticipant(String sessionId, UUID userId, String username) {
    Participant p = new Participant(userId, username, sessionId, Instant.now());
    participants.put(sessionId, p);
    touch();
    return p;
  }

  public Participant removeParticipant(String sessionId) {
    Participant p = participants.remove(sessionId);
    touch();
    return p;
  }

  public List<Participant> otherParticipants(String sessionId) {
    List<Participant> out = new ArrayList<>();
    for (Participant p : participants.values()) {
      if (!p.sessionId().equals(sessionId)) out.add(p);
    }
    return out;
  }

  public record Participant(UUID userId, String username, String sessionId, Instant joinedAt) {}
}