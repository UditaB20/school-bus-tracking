package com.bustracking.server.controller;

import com.bustracking.server.dto.SubscriptionDto;
import com.bustracking.server.dto.SubscriptionRequest;
import com.bustracking.server.model.Bus;
import com.bustracking.server.security.CurrentUser;
import com.bustracking.server.service.BusAccessService;
import com.bustracking.server.service.SubscriptionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

@RestController
@RequestMapping("/api/parent")
@PreAuthorize("hasRole('PARENT')")
@RequiredArgsConstructor
public class ParentController {
    private final BusAccessService access;
    private final SubscriptionService subscriptionService;

    /** Buses this parent can track: assigned by an admin, or subscribed to. */
    @GetMapping("/buses")
    public List<Bus> myBuses(Principal principal) {
        return access.visibleBusesForParent(CurrentUser.id(principal));
    }

    /** Buses this parent may subscribe to. */
    @GetMapping("/buses/available")
    public List<Bus> available(Principal principal) {
        return subscriptionService.subscribable(CurrentUser.id(principal));
    }

    @GetMapping("/subscriptions")
    public List<SubscriptionDto> subscriptions(Principal principal) {
        return subscriptionService.forUser(CurrentUser.id(principal));
    }

    /** Subscribe to a bus, or change the target stop of an existing subscription. */
    @PostMapping("/subscriptions")
    @ResponseStatus(HttpStatus.OK)
    public SubscriptionDto subscribe(@Valid @RequestBody SubscriptionRequest req, Principal principal) {
        return subscriptionService.upsert(CurrentUser.id(principal), req);
    }

    @DeleteMapping("/subscriptions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unsubscribe(@PathVariable String id, Principal principal) {
        subscriptionService.delete(CurrentUser.id(principal), id);
    }
}
