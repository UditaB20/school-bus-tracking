package com.bustracking.server.dto;

import java.time.Instant;

/** Pushed to /topic/user/{userId}/alerts. */
public record AlertMessage(
        String message,
        String busId,
        String busNumber,
        String stopId,
        String stopName,
        String targetStopId,
        String targetStopName,
        Instant timestamp) {}
