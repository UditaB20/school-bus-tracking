package com.bustracking.server.controller;

import com.bustracking.server.model.BulletinUpdate;
import com.bustracking.server.service.BulletinService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/updates")
@RequiredArgsConstructor
public class BulletinController {
    private final BulletinService bulletinService;

    /** Latest 50 announcements, newest first. Any signed-in role. */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public List<BulletinUpdate> recent() {
        return bulletinService.recent();
    }
}
