package com.bustracking.server.controller;

import com.bustracking.server.model.Bus;
import com.bustracking.server.security.CurrentUser;
import com.bustracking.server.service.LocationService;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;

@RestController
@RequestMapping("/api/driver")
@PreAuthorize("hasRole('DRIVER')")
@RequiredArgsConstructor
public class DriverController {
    private final LocationService locationService;

    public record ShiftStartRequest(Double lat, Double lng) {}

    @GetMapping("/bus")
    public Bus myBus(Principal principal) {
        return locationService.busForDriver(CurrentUser.id(principal));
    }

    /** Marks the bus active and starts a new trip (which resets proximity-alert deduplication). */
    @PostMapping("/shift/start")
    public Bus startShift(@RequestBody(required = false) ShiftStartRequest req, Principal principal) {
        return locationService.startShift(CurrentUser.id(principal),
                req == null ? null : req.lat(), req == null ? null : req.lng());
    }

    @PostMapping("/shift/end")
    public Bus endShift(Principal principal) {
        return locationService.endShift(CurrentUser.id(principal));
    }
}
