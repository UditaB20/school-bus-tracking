package com.bustracking.server.model;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("buses")
public class Bus {
    @Id
    private String id;

    @Indexed(unique = true)
    private String busNumber;

    @Indexed
    private String driverId;

    private GeoPoint currentLocation;

    @Field("isActive")
    @JsonProperty("isActive")
    private boolean active;

    private String source;
    private String destination;

    /** Ordered list of stops along the route. */
    @Builder.Default
    private List<Stop> stops = new ArrayList<>();

    /** Encoded Google Maps polyline of the road-snapped route (overview_polyline). */
    private String routePolyline;

    /** Changes every time the driver starts a shift; used to fire geofence alerts once per trip. */
    private String currentTripId;

    private Instant lastUpdated;
}
