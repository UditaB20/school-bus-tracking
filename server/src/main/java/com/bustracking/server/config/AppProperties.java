package com.bustracking.server.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

/**
 * Typed application settings (see application.yml). Secrets come from environment variables.
 */
@ConfigurationProperties(prefix = "app")
public record AppProperties(Jwt jwt, Cors cors, Geofence geofence, Parents parents, Seed seed) {

    public record Jwt(String secret, long expirationMinutes) {}

    public record Cors(List<String> allowedOrigins) {}

    /** radiusMeters: distance at which a bus counts as having "reached" a stop. */
    public record Geofence(double radiusMeters) {}

    /** canSubscribeAnyBus: if false, parents may only subscribe to buses an admin assigned to them. */
    public record Parents(boolean canSubscribeAnyBus) {}

    /** Optional first admin account, created on startup if no admin exists. */
    public record Seed(String adminEmail, String adminPassword, String adminName) {}
}
