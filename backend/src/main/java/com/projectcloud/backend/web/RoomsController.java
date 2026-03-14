package com.projectcloud.backend.web;

import com.projectcloud.backend.rooms.RoomManager;
import com.projectcloud.backend.rooms.RoomState;
import com.projectcloud.backend.security.UserPrincipal;
import com.projectcloud.backend.web.dto.RoomCreateResponse;
import com.projectcloud.backend.web.dto.RoomInfoResponse;
import java.time.Duration;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms")
public class RoomsController {
  private static final Duration TTL = Duration.ofMinutes(30);

  private final RoomManager roomManager;

  public RoomsController(RoomManager roomManager) {
    this.roomManager = roomManager;
  }

  @PostMapping
  @ResponseStatus(HttpStatus.CREATED)
  public RoomCreateResponse create(Authentication auth) {
    UserPrincipal principal = (UserPrincipal) auth.getPrincipal();
    RoomState room = roomManager.createRoom(principal);
    return new RoomCreateResponse(room.code(), TTL.toSeconds());
  }

  @GetMapping("/{code}")
  public RoomInfoResponse info(@PathVariable String code) {
    RoomState room = roomManager.get(code).orElse(null);
    if (room == null) {
      throw new RoomNotFoundException();
    }
    return new RoomInfoResponse(room.code(), room.participantCount(), room.createdAt());
  }

  @ResponseStatus(HttpStatus.NOT_FOUND)
  private static class RoomNotFoundException extends RuntimeException {}
}