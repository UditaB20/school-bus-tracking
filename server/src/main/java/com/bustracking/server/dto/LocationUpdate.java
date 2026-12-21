package com.bustracking.server.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;

/** What a driver sends to /app/bus.updateLocation. busId is optional; the server uses the driver's own bus. */
public record LocationUpdate(
        String busId,
        @NotNull @DecimalMin("-90") @DecimalMax("90") Double lat,
        @NotNull @DecimalMin("-180") @DecimalMax("180") Double lng,
        Double heading,
        Double speed) {}
