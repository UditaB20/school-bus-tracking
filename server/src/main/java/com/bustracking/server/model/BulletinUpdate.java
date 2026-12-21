package com.bustracking.server.model;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.mongodb.core.mapping.Document;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Document("bulletin_updates")
public class BulletinUpdate {

    public enum Type { GENERAL, ARRIVAL, DEPARTURE, DELAY, SCHEDULE_CHANGE }

    @Id
    private String id;
    private String title;
    private String message;
    private Type type;
    /** Optional: the bus this update is about. Null means it applies to everyone. */
    private String busId;
    private String authorId;
    private String authorName;

    @CreatedDate
    private Instant createdAt;
    @LastModifiedDate
    private Instant updatedAt;
}
