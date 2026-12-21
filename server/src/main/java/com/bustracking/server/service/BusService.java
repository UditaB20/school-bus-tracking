package com.bustracking.server.service;

import com.bustracking.server.dto.AdminDtos.BusRequest;
import com.bustracking.server.dto.RouteUpdateRequest;
import com.bustracking.server.exception.ApiException;
import com.bustracking.server.model.Bus;
import com.bustracking.server.model.Role;
import com.bustracking.server.model.Stop;
import com.bustracking.server.model.Subscription;
import com.bustracking.server.model.User;
import com.bustracking.server.repository.BusRepository;
import com.bustracking.server.repository.SubscriptionRepository;
import com.bustracking.server.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class BusService {
    private final BusRepository buses;
    private final UserRepository users;
    private final SubscriptionRepository subscriptions;

    public List<Bus> all() {
        return buses.findAll();
    }

    public List<Bus> active() {
        return buses.findByActiveTrue();
    }

    public Bus get(String id) {
        return buses.findById(id).orElseThrow(() -> ApiException.notFound("Bus"));
    }

    public Bus create(BusRequest req) {
        if (buses.existsByBusNumberIgnoreCase(req.busNumber().trim())) {
            throw ApiException.conflict("Bus number already exists");
        }
        String driverId = blankToNull(req.driverId());
        checkDriver(driverId, null);
        Bus bus = Bus.builder()
                .busNumber(req.busNumber().trim())
                .driverId(driverId)
                .source(blankToNull(req.source()))
                .destination(blankToNull(req.destination()))
                .active(false)
                .build();
        return buses.save(bus);
    }

    public Bus update(String id, BusRequest req) {
        Bus bus = get(id);
        String number = req.busNumber().trim();
        if (!number.equalsIgnoreCase(bus.getBusNumber()) && buses.existsByBusNumberIgnoreCase(number)) {
            throw ApiException.conflict("Bus number already exists");
        }
        String driverId = blankToNull(req.driverId());
        checkDriver(driverId, id);
        bus.setBusNumber(number);
        bus.setDriverId(driverId);
        bus.setSource(blankToNull(req.source()));
        bus.setDestination(blankToNull(req.destination()));
        return buses.save(bus);
    }

    public void delete(String id) {
        Bus bus = get(id);
        subscriptions.deleteByBusId(id);
        for (User parent : users.findByAssignedBusIdsContaining(id)) {
            parent.getAssignedBusIds().remove(id);
            users.save(parent);
        }
        buses.delete(bus);
    }

    /**
     * Saves the ordered stops and the encoded road-snapped polyline. Stops sent with an existing id
     * keep it (so parents' target stops survive edits); new stops get a fresh id. Subscriptions whose
     * target stop was removed keep following the bus but lose their target stop.
     */
    public Bus updateRoute(String id, RouteUpdateRequest req) {
        Bus bus = get(id);
        Set<String> existingIds = new HashSet<>();
        bus.getStops().forEach(s -> existingIds.add(s.getId()));

        Set<String> used = new HashSet<>();
        List<Stop> stops = new ArrayList<>();
        for (RouteUpdateRequest.StopInput in : req.stops()) {
            String stopId = in.id();
            if (stopId == null || stopId.isBlank() || !existingIds.contains(stopId) || used.contains(stopId)) {
                stopId = UUID.randomUUID().toString();
            }
            used.add(stopId);
            stops.add(Stop.builder()
                    .id(stopId)
                    .name(in.name().trim())
                    .lat(in.lat())
                    .lng(in.lng())
                    .arrivalTime(blankToNull(in.arrivalTime()))
                    .build());
        }
        bus.setStops(stops);
        bus.setRoutePolyline(stops.size() < 2 ? null : blankToNull(req.routePolyline()));
        if (req.source() != null) bus.setSource(blankToNull(req.source()));
        if (req.destination() != null) bus.setDestination(blankToNull(req.destination()));
        Bus saved = buses.save(bus);

        for (Subscription sub : subscriptions.findByBusId(id)) {
            if (sub.getTargetStopId() != null && !used.contains(sub.getTargetStopId())) {
                sub.setTargetStopId(null);
                subscriptions.save(sub);
            }
        }
        return saved;
    }

    public User assignParent(String parentId, String busId) {
        User parent = parent(parentId);
        get(busId);
        if (!parent.getAssignedBusIds().contains(busId)) {
            parent.getAssignedBusIds().add(busId);
            users.save(parent);
        }
        return parent;
    }

    public User unassignParent(String parentId, String busId) {
        User parent = parent(parentId);
        if (parent.getAssignedBusIds().remove(busId)) {
            users.save(parent);
        }
        return parent;
    }

    private User parent(String parentId) {
        User parent = users.findById(parentId).orElseThrow(() -> ApiException.notFound("Parent"));
        if (parent.getRole() != Role.PARENT) throw ApiException.badRequest("User is not a parent");
        return parent;
    }

    /** A driver must exist, have the DRIVER role, and drive at most one bus. */
    private void checkDriver(String driverId, String busId) {
        if (driverId == null) return;
        User driver = users.findById(driverId).orElseThrow(() -> ApiException.notFound("Driver"));
        if (driver.getRole() != Role.DRIVER) throw ApiException.badRequest("User is not a driver");
        boolean taken = buses.findByDriverId(driverId).stream().anyMatch(b -> !b.getId().equals(busId));
        if (taken) throw ApiException.conflict("Driver is already assigned to another bus");
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
