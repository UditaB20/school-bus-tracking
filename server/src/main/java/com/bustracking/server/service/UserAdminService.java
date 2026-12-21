package com.bustracking.server.service;

import com.bustracking.server.dto.UserDto;
import com.bustracking.server.exception.ApiException;
import com.bustracking.server.model.Bus;
import com.bustracking.server.model.Role;
import com.bustracking.server.model.User;
import com.bustracking.server.repository.BusRepository;
import com.bustracking.server.repository.SubscriptionRepository;
import com.bustracking.server.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class UserAdminService {
    private final UserRepository users;
    private final BusRepository buses;
    private final SubscriptionRepository subscriptions;

    /** All users grouped by role: { "ADMIN": [...], "DRIVER": [...], "PARENT": [...] }. */
    public Map<Role, List<UserDto>> groupedByRole() {
        Map<Role, List<UserDto>> grouped = new EnumMap<>(Role.class);
        for (Role r : Role.values()) grouped.put(r, List.of());
        grouped.putAll(users.findAll().stream()
                .sorted(Comparator.comparing(u -> u.getName() == null ? "" : u.getName().toLowerCase()))
                .map(UserDto::from)
                .collect(Collectors.groupingBy(UserDto::role, () -> new EnumMap<>(Role.class), Collectors.toList())));
        return grouped;
    }

    public void delete(String id, String requesterId) {
        if (id.equals(requesterId)) throw ApiException.badRequest("You can't delete your own account");
        User user = users.findById(id).orElseThrow(() -> ApiException.notFound("User"));
        if (user.getRole() == Role.DRIVER) {
            for (Bus bus : buses.findByDriverId(id)) {
                bus.setDriverId(null);
                bus.setActive(false);
                buses.save(bus);
            }
        }
        subscriptions.deleteByUserId(id);
        users.delete(user);
    }
}
