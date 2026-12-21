package com.bustracking.server.security;

import com.bustracking.server.model.Role;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

import java.security.Principal;

/** Reads the user id and role from an authenticated JWT principal (REST or STOMP). */
public final class CurrentUser {
    private CurrentUser() {}

    public static String id(Principal principal) {
        return principal.getName();
    }

    public static Role role(Principal principal) {
        if (principal instanceof JwtAuthenticationToken jwt) {
            String role = jwt.getToken().getClaimAsString(JwtService.ROLE_CLAIM);
            return role == null ? null : Role.valueOf(role);
        }
        if (principal instanceof Authentication auth) {
            for (var a : auth.getAuthorities()) {
                String name = a.getAuthority();
                if (name != null && name.startsWith("ROLE_")) {
                    try {
                        return Role.valueOf(name.substring(5));
                    } catch (IllegalArgumentException ignored) {
                        // not one of our roles
                    }
                }
            }
        }
        return null;
    }
}
