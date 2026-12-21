package com.bustracking.server.repository;

import com.bustracking.server.model.GeofenceAlertLog;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface GeofenceAlertLogRepository extends MongoRepository<GeofenceAlertLog, String> {
}
