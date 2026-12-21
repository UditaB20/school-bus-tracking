package com.bustracking.server.service;

import com.bustracking.server.dto.AuthDtos.AuthResponse;
import com.bustracking.server.dto.AuthDtos.LoginRequest;
import com.bustracking.server.dto.AuthDtos.RegisterRequest;
import com.bustracking.server.dto.UserDto;
import com.bustracking.server.exception.ApiException;
import com.bustracking.server.model.Role;
import com.bustracking.server.model.User;
import com.bustracking.server.repository.UserRepository;
import com.bustracking.server.security.JwtService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.Locale;

@Service
@RequiredArgsConstructor
public class AuthService {
    private final UserRepository users;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    /** Public sign-up. ADMIN accounts can't self-register; an existing admin creates them. */
    public AuthResponse register(RegisterRequest req) {
        if (req.role() == Role.ADMIN) {
            throw ApiException.forbidden("Admin accounts can only be created by an existing admin");
        }
        User user = createUser(req.name(), req.email(), req.password(), req.role());
        return new AuthResponse(jwtService.issue(user), UserDto.from(user));
    }

    public AuthResponse login(LoginRequest req) {
        User user = users.findByEmailIgnoreCase(normalize(req.email()))
                .filter(u -> passwordEncoder.matches(req.password(), u.getPassword()))
                .orElseThrow(() -> new BadCredentialsException("Invalid credentials"));
        return new AuthResponse(jwtService.issue(user), UserDto.from(user));
    }

    public User createUser(String name, String email, String rawPassword, Role role) {
        String normalized = normalize(email);
        if (users.existsByEmailIgnoreCase(normalized)) {
            throw ApiException.conflict("Email is already registered");
        }
        User user = User.builder()
                .name(name.trim())
                .email(normalized)
                .password(passwordEncoder.encode(rawPassword))
                .role(role)
                .build();
        return users.save(user);
    }

    public UserDto me(String userId) {
        return users.findById(userId).map(UserDto::from).orElseThrow(() -> ApiException.notFound("User"));
    }

    private static String normalize(String email) {
        return email.trim().toLowerCase(Locale.ROOT);
    }
}
