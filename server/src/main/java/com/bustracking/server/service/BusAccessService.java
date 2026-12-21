package com.bustracking.server.service;

import com.bustracking.server.model.Bus;
import com.bustracking.server.model.Role;
import com.bustracking.server.model.User;
import com.bustracking.server.repository.BusRepository;
import com.bustracking.server.repository.SubscriptionRepository;
import com.bustracking.server.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

/** Decides which buses a user may see. Shared by REST endpoints and STOMP topic subscriptions. */
@Service
@RequiredArgsConstructor
public class BusAccessService {
    private final UserRepository users;
    private final BusRepository buses;
    private final SubscriptionRepository subscriptions;

    public boolean canView(String userId, Role role, String busId) {
        if (role == null || busId == null) return false;
        return switch (role) {
            case ADMIN -> true;
            case DRIVER -> buses.findById(busId).map(b -> userId.equals(b.getDriverId())).orElse(false);
            case PARENT -> visibleBusIdsForParent(userId).contains(busId);
        };
    }

    /** A parent sees the buses an admin assigned to them plus the buses they subscribed to. */
    public Set<String> visibleBusIdsForParent(String userId) {
        Set<String> ids = new LinkedHashSet<>();
        users.findById(userId).map(User::getAssignedBusIds).ifPresent(ids::addAll);
        subscriptions.findByUserId(userId).forEach(s -> ids.add(s.getBusId()));
        return ids;
    }

    public List<Bus> visibleBusesForParent(String userId) {
        Set<String> ids = visibleBusIdsForParent(userId);
        if (ids.isEmpty()) return List.of();
        return buses.findAllById(ids).stream().toList();
    }
}
