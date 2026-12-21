package com.bustracking.server.repository;

import com.bustracking.server.model.Bus;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface BusRepository extends MongoRepository<Bus, String> {
    Optional<Bus> findFirstByDriverId(String driverId);
    List<Bus> findByDriverId(String driverId);
    List<Bus> findByActiveTrue();
    boolean existsByBusNumberIgnoreCase(String busNumber);
}
