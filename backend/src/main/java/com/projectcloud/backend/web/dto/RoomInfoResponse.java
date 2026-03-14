package com.projectcloud.backend.web.dto;

import java.time.Instant;

public record RoomInfoResponse(String roomCode, int participantCount, Instant createdAt) {}