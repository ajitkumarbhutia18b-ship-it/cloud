package com.projectcloud.backend.security;

import java.util.UUID;

public record UserPrincipal(UUID id, String username) {}