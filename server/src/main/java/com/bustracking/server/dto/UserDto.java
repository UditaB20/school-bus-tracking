package com.bustracking.server.dto;

import com.bustracking.server.model.Role;
import com.bustracking.server.model.User;

import java.util.List;

public record UserDto(String id, String name, String email, Role role, List<String> assignedBusIds) {
    public static UserDto from(User u) {
        return new UserDto(u.getId(), u.getName(), u.getEmail(), u.getRole(),
                u.getAssignedBusIds() == null ? List.of() : List.copyOf(u.getAssignedBusIds()));
    }
}
