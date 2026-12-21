package com.bustracking.server.controller;

import com.bustracking.server.dto.LocationUpdate;
import com.bustracking.server.exception.ApiException;
import com.bustracking.server.security.CurrentUser;
import com.bustracking.server.service.LocationService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.handler.annotation.MessageExceptionHandler;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.annotation.SendToUser;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.Map;

/**
 * Drivers publish GPS fixes to /app/bus.updateLocation. The server re-broadcasts them to
 * /topic/bus/{busId} and /topic/admin/all-buses, then runs geofencing.
 * Only drivers can send here (enforced in StompAuthChannelInterceptor).
 */
@Slf4j
@Controller
@RequiredArgsConstructor
public class LocationController {
    private final LocationService locationService;

    @MessageMapping("bus.updateLocation")
    public void updateLocation(@Payload LocationUpdate update, Principal principal) {
        locationService.handleDriverUpdate(CurrentUser.id(principal), update);
    }

    @MessageExceptionHandler
    @SendToUser(destinations = "/queue/errors", broadcast = false)
    public Map<String, String> handleError(Exception ex) {
        String message = ex instanceof ApiException ? ex.getMessage() : "Could not process location update";
        if (!(ex instanceof ApiException)) log.warn("Location update failed", ex);
        return Map.of("error", message);
    }
}
