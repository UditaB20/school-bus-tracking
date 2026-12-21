package com.bustracking.server.service;

import com.bustracking.server.dto.BusLocationMessage;
import com.bustracking.server.dto.LocationUpdate;
import com.bustracking.server.exception.ApiException;
import com.bustracking.server.model.Bus;
import com.bustracking.server.model.GeoPoint;
import com.bustracking.server.repository.BusRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.UUID;

/** Driver shifts and live GPS: persists the position, fans it out over STOMP, then runs geofencing. */
@Service
@RequiredArgsConstructor
public class LocationService {
    public static final String ALL_BUSES_TOPIC = "/topic/admin/all-buses";

    private final BusRepository buses;
    private final MongoTemplate mongo;
    private final SimpMessagingTemplate messaging;
    private final GeofencingService geofencing;

    public static String busTopic(String busId) {
        return "/topic/bus/" + busId;
    }

    public Bus busForDriver(String driverId) {
        return buses.findFirstByDriverId(driverId)
                .orElseThrow(() -> ApiException.notFound("No bus is assigned to you yet. Bus"));
    }

    public Bus startShift(String driverId, Double lat, Double lng) {
        Bus bus = busForDriver(driverId);
        bus.setActive(true);
        bus.setCurrentTripId(UUID.randomUUID().toString());
        if (lat != null && lng != null) bus.setCurrentLocation(new GeoPoint(lat, lng));
        bus.setLastUpdated(Instant.now());
        Bus saved = buses.save(bus);
        broadcast(saved, null, null);
        return saved;
    }

    public Bus endShift(String driverId) {
        Bus bus = busForDriver(driverId);
        bus.setActive(false);
        bus.setLastUpdated(Instant.now());
        Bus saved = buses.save(bus);
        broadcast(saved, null, null);
        return saved;
    }

    /**
     * Handles one GPS fix from a driver. Updates are ignored while the shift is off, so a
     * stale browser tab can't move the bus.
     */
    public BusLocationMessage handleDriverUpdate(String driverId, LocationUpdate update) {
        if (update == null || update.lat() == null || update.lng() == null
                || Math.abs(update.lat()) > 90 || Math.abs(update.lng()) > 180) {
            throw ApiException.badRequest("Invalid coordinates");
        }
        Bus bus = busForDriver(driverId);
        if (update.busId() != null && !update.busId().isBlank() && !update.busId().equals(bus.getId())) {
            throw ApiException.forbidden("You can only report the location of your own bus");
        }
        if (!bus.isActive()) {
            throw ApiException.badRequest("Start your shift before sending your location");
        }
        Instant now = Instant.now();
        GeoPoint point = new GeoPoint(update.lat(), update.lng());
        // Partial update so a concurrent route edit by an admin isn't overwritten.
        mongo.updateFirst(Query.query(Criteria.where("_id").is(bus.getId())),
                new Update().set("currentLocation", point).set("lastUpdated", now), Bus.class);
        bus.setCurrentLocation(point);
        bus.setLastUpdated(now);

        BusLocationMessage msg = broadcast(bus, update.heading(), update.speed());
        geofencing.evaluate(bus, update.lat(), update.lng());
        return msg;
    }

    private BusLocationMessage broadcast(Bus bus, Double heading, Double speed) {
        GeoPoint p = bus.getCurrentLocation();
        BusLocationMessage msg = new BusLocationMessage(bus.getId(), bus.getBusNumber(),
                p == null ? null : p.getLat(), p == null ? null : p.getLng(),
                heading, speed, bus.isActive(), bus.getLastUpdated());
        messaging.convertAndSend(busTopic(bus.getId()), msg);
        messaging.convertAndSend(ALL_BUSES_TOPIC, msg);
        return msg;
    }
}
