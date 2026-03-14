package com.projectcloud.backend.rooms;

import com.projectcloud.backend.security.UserPrincipal;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Collection;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

@Component
public class RoomManager {
  private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  private static final int CODE_LEN = 8;

  private final SecureRandom random = new SecureRandom();
  private final ConcurrentHashMap<String, RoomState> rooms = new ConcurrentHashMap<>();

  public RoomState createRoom(UserPrincipal createdBy) {
    String code;
    do {
      code = generateCode();
    } while (rooms.containsKey(code));

    RoomState room = new RoomState(code, Instant.now(), createdBy.id(), createdBy.username());
    rooms.put(code, room);
    return room;
  }

  public Optional<RoomState> get(String code) {
    if (code == null) return Optional.empty();
    return Optional.ofNullable(rooms.get(normalize(code)));
  }

  public boolean exists(String code) {
    return get(code).isPresent();
  }

  public RoomState remove(String code) {
    if (code == null) return null;
    return rooms.remove(normalize(code));
  }

  public Collection<RoomState> allRooms() {
    return rooms.values();
  }

  private String normalize(String code) {
    return code.trim().toUpperCase(Locale.ROOT);
  }

  private String generateCode() {
    StringBuilder sb = new StringBuilder(CODE_LEN);
    for (int i = 0; i < CODE_LEN; i++) {
      int idx = random.nextInt(ALPHABET.length());
      sb.append(ALPHABET.charAt(idx));
    }
    return sb.toString();
  }
}