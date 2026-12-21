package com.bustracking.server.dto;

import jakarta.validation.constraints.NotBlank;

/** targetStopId is optional: without it the parent follows the bus but gets no proximity alerts. */
public record SubscriptionRequest(@NotBlank String busId, String targetStopId) {}
