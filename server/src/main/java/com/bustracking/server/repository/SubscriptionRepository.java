package com.bustracking.server.repository;

import com.bustracking.server.model.Subscription;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface SubscriptionRepository extends MongoRepository<Subscription, String> {
    List<Subscription> findByUserId(String userId);
    Optional<Subscription> findByUserIdAndBusId(String userId, String busId);
    boolean existsByUserIdAndBusId(String userId, String busId);
    List<Subscription> findByBusIdAndTargetStopIdIn(String busId, Collection<String> targetStopIds);
    List<Subscription> findByBusId(String busId);
    void deleteByUserId(String userId);
    void deleteByBusId(String busId);
}
