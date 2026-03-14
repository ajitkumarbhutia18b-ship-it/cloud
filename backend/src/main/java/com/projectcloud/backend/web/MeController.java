package com.projectcloud.backend.web;

import com.projectcloud.backend.security.UserPrincipal;
import com.projectcloud.backend.web.dto.MeDto;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/me")
public class MeController {

  @GetMapping
  public MeDto me(Authentication auth) {
    UserPrincipal principal = (UserPrincipal) auth.getPrincipal();
    return new MeDto(principal.id(), principal.username());
  }
}