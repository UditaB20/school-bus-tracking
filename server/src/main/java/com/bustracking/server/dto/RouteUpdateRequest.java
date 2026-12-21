package com.bustracking.server.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Body of PUT /api/admin/buses/{id}/route. Stops are in route order. */
public record RouteUpdateRequest(
        @NotNull @Size(max = 25) List<@Valid StopInput> stops,
        @Size(max = 100_000) String routePolyline,
        @Size(max = 120) String source,
        @Size(max = 120) String destination) {

    /** id may be null for a new stop; pass the existing id to keep parents' subscriptions. */
    public record StopInput(
            String id,
            @NotBlank @Size(max = 120) String name,
            @NotNull @DecimalMin("-90") @DecimalMax("90") Double lat,
            @NotNull @DecimalMin("-180") @DecimalMax("180") Double lng,
            @Size(max = 20) String arrivalTime) {}
}
