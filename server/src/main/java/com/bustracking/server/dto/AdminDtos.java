package com.bustracking.server.dto;

import com.bustracking.server.model.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class AdminDtos {
    private AdminDtos() {}

    public record CreateUserRequest(
            @NotBlank @Size(max = 100) String name,
            @NotBlank @Email String email,
            @NotBlank @Size(min = 6, max = 100) String password,
            @NotNull Role role) {}

    public record BusRequest(
            @NotBlank @Size(max = 30) String busNumber,
            String driverId,
            @Size(max = 120) String source,
            @Size(max = 120) String destination) {}

    public record AssignBusRequest(@NotBlank String parentId, @NotBlank String busId) {}
}
