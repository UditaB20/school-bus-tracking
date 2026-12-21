package com.bustracking.server.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.CompoundIndex;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

/** A parent following a bus, optionally with the stop where their child gets on or off. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("subscriptions")
@CompoundIndex(name = "user_bus_unique", def = "{'userId': 1, 'busId': 1}", unique = true)
@CompoundIndex(name = "bus_target", def = "{'busId': 1, 'targetStopId': 1}")
public class Subscription {
    @Id
    private String id;
    private String userId;
    private String busId;
    private String targetStopId;

    @CreatedDate
    private Instant createdAt;
}
