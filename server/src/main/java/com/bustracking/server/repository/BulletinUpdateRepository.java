package com.bustracking.server.repository;

import com.bustracking.server.model.BulletinUpdate;
import org.springframework.data.mongodb.repository.MongoRepository;

import java.util.List;

public interface BulletinUpdateRepository extends MongoRepository<BulletinUpdate, String> {
    List<BulletinUpdate> findTop50ByOrderByCreatedAtDesc();
}
