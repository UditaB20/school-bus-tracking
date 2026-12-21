package com.bustracking.server.service;

import com.bustracking.server.config.AppProperties;
import com.bustracking.server.dto.AlertMessage;
import com.bustracking.server.model.Bus;
import com.bustracking.server.model.GeofenceAlertLog;
import com.bustracking.server.model.Stop;
import com.bustracking.server.model.Subscription;
import com.bustracking.server.repository.GeofenceAlertLogRepository;
import com.bustracking.server.repository.SubscriptionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Stop-based proximity alerts.
 * <p>
 * On each GPS update, finds the stops within the geofence radius of the bus. For each such stop at
 * index i, parents whose target stop is at index i+1 get "Bus [busNumber] reached [stop i name]"
 * on /topic/user/{userId}/alerts. Each (trip, parent, stop) alert is sent once: a unique index on
 * geofence_alerts rejects repeats. A trip starts when the driver starts a shift.
 * A parent whose target is the first stop has no prior stop, so gets no proximity alert.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class GeofencingService {
    private static final double EARTH_RADIUS_M = 6_371_000d;

    private final SubscriptionRepository subscriptions;
    private final GeofenceAlertLogRepository alertLog;
    private final SimpMessagingTemplate messaging;
    private final AppProperties props;

    public static String alertTopic(String userId) {
        return "/topic/user/" + userId + "/alerts";
    }

    /** Returns the number of alerts sent (useful for tests and logging). */
    public int evaluate(Bus bus, double lat, double lng) {
        List<Stop> stops = bus.getStops();
        if (bus.getCurrentTripId() == null || stops == null || stops.size() < 2) return 0;
        double radius = radiusMeters();

        // target stop id -> the stop right before it that the bus is now within range of
        Map<String, Stop> reachedPriorByTarget = new LinkedHashMap<>();
        for (int i = 0; i < stops.size() - 1; i++) {
            Stop stop = stops.get(i);
            if (haversineMeters(lat, lng, stop.getLat(), stop.getLng()) <= radius) {
                reachedPriorByTarget.put(stops.get(i + 1).getId(), stop);
            }
        }
        if (reachedPriorByTarget.isEmpty()) return 0;

        int sent = 0;
        for (Subscription sub : subscriptions.findByBusIdAndTargetStopIdIn(bus.getId(), reachedPriorByTarget.keySet())) {
            Stop prior = reachedPriorByTarget.get(sub.getTargetStopId());
            if (prior == null || !markSent(bus, sub.getUserId(), prior.getId())) continue;
            Stop target = stops.stream().filter(s -> s.getId().equals(sub.getTargetStopId())).findFirst().orElse(null);
            AlertMessage alert = new AlertMessage(
                    "Bus " + bus.getBusNumber() + " reached " + prior.getName(),
                    bus.getId(), bus.getBusNumber(), prior.getId(), prior.getName(),
                    sub.getTargetStopId(), target == null ? null : target.getName(), Instant.now());
            messaging.convertAndSend(alertTopic(sub.getUserId()), alert);
            sent++;
        }
        if (sent > 0) log.info("Bus {}: sent {} proximity alert(s)", bus.getBusNumber(), sent);
        return sent;
    }

    private boolean markSent(Bus bus, String userId, String stopId) {
        try {
            alertLog.insert(GeofenceAlertLog.builder()
                    .tripId(bus.getCurrentTripId()).userId(userId).busId(bus.getId()).stopId(stopId)
                    .sentAt(Instant.now()).build());
            return true;
        } catch (DuplicateKeyException alreadySent) {
            return false;
        }
    }

    private double radiusMeters() {
        return props.geofence() == null || props.geofence().radiusMeters() <= 0 ? 200 : props.geofence().radiusMeters();
    }

    /** Great-circle distance in meters. */
    public static double haversineMeters(double lat1, double lng1, double lat2, double lng2) {
        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }
}
