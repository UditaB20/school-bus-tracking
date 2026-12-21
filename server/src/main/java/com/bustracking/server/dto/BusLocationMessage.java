package com.bustracking.server.dto;

import com.fasterxml.jackson.annotation.JsonProperty;

import java.time.Instant;

/** Broadcast to /topic/bus/{busId} and /topic/admin/all-buses. */
public record BusLocationMessage(
        String busId,
        String busNumber,
        Double lat,
        Double lng,
        Double heading,
        Double speed,
        @JsonProperty("isActive") boolean isActive,
        Instant timestamp) {}
