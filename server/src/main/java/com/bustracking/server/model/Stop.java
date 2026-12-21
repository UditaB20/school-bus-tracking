package com.bustracking.server.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/** A stop on a bus route. Stops are stored in route order on the Bus document. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Stop {
    private String id;
    private String name;
    private double lat;
    private double lng;
    /** Scheduled arrival, free text such as "07:45". */
    private String arrivalTime;
}
