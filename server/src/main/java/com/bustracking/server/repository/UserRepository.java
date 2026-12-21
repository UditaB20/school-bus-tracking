package com.bustracking.server.repository;

import com.bustracking.server.model.Role;
import com.bustracking.server.model.User;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends MongoRepository<User, String> {
    Optional<User> findByEmailIgnoreCase(String email);
    boolean existsByEmailIgnoreCase(String email);
    boolean existsByRole(Role role);
    List<User> findByAssignedBusIdsContaining(String busId);
}
