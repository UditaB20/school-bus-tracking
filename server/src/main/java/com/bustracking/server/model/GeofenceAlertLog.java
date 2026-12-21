package com.bustracking.server.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

/**
 * Records that an alert was sent, so each (trip, parent, stop) alert fires only once.
 * The unique index makes deduplication safe across concurrent GPS updates and restarts.
 * Entries expire after 2 days.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("geofence_alerts")
@CompoundIndex(name = "trip_user_stop_unique", def = "{'tripId': 1, 'userId': 1, 'stopId': 1}", unique = true)
public class GeofenceAlertLog {
    @Id
    private String id;
    private String tripId;
    private String userId;
    private String busId;
    private String stopId;

    @Indexed(expireAfter = "2d")
    private Instant sentAt;
}
