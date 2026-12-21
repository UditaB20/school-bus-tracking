package com.bustracking.server.dto;

import com.bustracking.server.model.Bus;
import com.bustracking.server.model.Stop;
import com.bustracking.server.model.Subscription;

/** A subscription with the bus and stop names filled in for display. */
public record SubscriptionDto(String id, String busId, String busNumber, String targetStopId,
                              String targetStopName, String alertStopName) {

    public static SubscriptionDto of(Subscription s, Bus bus) {
        String target = null;
        String prior = null;
        if (bus != null && s.getTargetStopId() != null) {
            var stops = bus.getStops();
            for (int i = 0; i < stops.size(); i++) {
                Stop stop = stops.get(i);
                if (stop.getId().equals(s.getTargetStopId())) {
                    target = stop.getName();
                    prior = i > 0 ? stops.get(i - 1).getName() : null;
                }
            }
        }
        return new SubscriptionDto(s.getId(), s.getBusId(), bus == null ? null : bus.getBusNumber(),
                s.getTargetStopId(), target, prior);
    }
}
