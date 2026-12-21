package com.bustracking.server.service;

import com.bustracking.server.dto.BulletinEvent;
import com.bustracking.server.dto.BulletinRequest;
import com.bustracking.server.exception.ApiException;
import com.bustracking.server.model.BulletinUpdate;
import com.bustracking.server.repository.BulletinUpdateRepository;
import com.bustracking.server.repository.BusRepository;
import com.bustracking.server.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;

import java.util.List;

/** Announcements: every change is saved, then pushed to /topic/updates for all dashboards. */
@Service
@RequiredArgsConstructor
public class BulletinService {
    public static final String TOPIC = "/topic/updates";

    private final BulletinUpdateRepository repo;
    private final BusRepository buses;
    private final UserRepository users;
    private final SimpMessagingTemplate messaging;

    public List<BulletinUpdate> recent() {
        return repo.findTop50ByOrderByCreatedAtDesc();
    }

    public BulletinUpdate create(BulletinRequest req, String authorId) {
        BulletinUpdate update = BulletinUpdate.builder().authorId(authorId)
                .authorName(users.findById(authorId).map(u -> u.getName()).orElse("Admin"))
                .build();
        apply(update, req);
        BulletinUpdate saved = repo.save(update);
        messaging.convertAndSend(TOPIC, new BulletinEvent(BulletinEvent.Action.CREATED, saved));
        return saved;
    }

    public BulletinUpdate update(String id, BulletinRequest req) {
        BulletinUpdate update = repo.findById(id).orElseThrow(() -> ApiException.notFound("Update"));
        apply(update, req);
        BulletinUpdate saved = repo.save(update);
        messaging.convertAndSend(TOPIC, new BulletinEvent(BulletinEvent.Action.UPDATED, saved));
        return saved;
    }

    public void delete(String id) {
        BulletinUpdate update = repo.findById(id).orElseThrow(() -> ApiException.notFound("Update"));
        repo.delete(update);
        messaging.convertAndSend(TOPIC, new BulletinEvent(BulletinEvent.Action.DELETED,
                BulletinUpdate.builder().id(id).build()));
    }

    private void apply(BulletinUpdate update, BulletinRequest req) {
        String busId = req.busId() == null || req.busId().isBlank() ? null : req.busId();
        if (busId != null && !buses.existsById(busId)) throw ApiException.notFound("Bus");
        update.setTitle(req.title() == null || req.title().isBlank() ? null : req.title().trim());
        update.setMessage(req.message().trim());
        update.setType(req.type() == null ? BulletinUpdate.Type.GENERAL : req.type());
        update.setBusId(busId);
    }
}
