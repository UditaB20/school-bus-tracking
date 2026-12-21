package com.bustracking.server.controller;

import com.bustracking.server.dto.AuthDtos.AuthResponse;
import com.bustracking.server.dto.AuthDtos.LoginRequest;
import com.bustracking.server.dto.AuthDtos.RegisterRequest;
import com.bustracking.server.dto.UserDto;
import com.bustracking.server.security.CurrentUser;
import com.bustracking.server.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {
    private final AuthService authService;

    @PostMapping("/register")
    @ResponseStatus(HttpStatus.CREATED)
    public AuthResponse register(@Valid @RequestBody RegisterRequest req) {
        return authService.register(req);
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest req) {
        return authService.login(req);
    }

    @GetMapping("/me")
    public UserDto me(Principal principal) {
        return authService.me(CurrentUser.id(principal));
    }
}
