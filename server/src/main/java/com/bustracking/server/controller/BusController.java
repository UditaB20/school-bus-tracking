package com.bustracking.server.controller;

import com.bustracking.server.exception.ApiException;
import com.bustracking.server.model.Bus;
import com.bustracking.server.security.CurrentUser;
import com.bustracking.server.service.BusAccessService;
import com.bustracking.server.service.BusService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

@RestController
@RequestMapping("/api/buses")
@RequiredArgsConstructor
public class BusController {
    private final BusService busService;
    private final BusAccessService access;

    /** One bus with its route, for any role allowed to see it. */
    @GetMapping("/{id}")
    @PreAuthorize("isAuthenticated()")
    public Bus get(@PathVariable String id, Principal principal) {
        if (!access.canView(CurrentUser.id(principal), CurrentUser.role(principal), id)) {
            throw ApiException.notFound("Bus");
        }
        return busService.get(id);
    }
}
