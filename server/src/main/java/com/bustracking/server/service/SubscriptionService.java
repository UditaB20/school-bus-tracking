package com.bustracking.server.service;

import com.bustracking.server.config.AppProperties;
import com.bustracking.server.dto.SubscriptionDto;
import com.bustracking.server.dto.SubscriptionRequest;
import com.bustracking.server.exception.ApiException;
import com.bustracking.server.model.Bus;
import com.bustracking.server.model.Subscription;
import com.bustracking.server.model.User;
import com.bustracking.server.repository.BusRepository;
import com.bustracking.server.repository.SubscriptionRepository;
import com.bustracking.server.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
public class SubscriptionService {
    private final SubscriptionRepository subscriptions;
    private final BusRepository buses;
    private final UserRepository users;
    private final AppProperties props;

    public List<SubscriptionDto> forUser(String userId) {
        List<Subscription> subs = subscriptions.findByUserId(userId);
        Map<String, Bus> byId = buses.findAllById(subs.stream().map(Subscription::getBusId).toList())
                .stream().collect(Collectors.toMap(Bus::getId, Function.identity()));
        return subs.stream().map(s -> SubscriptionDto.of(s, byId.get(s.getBusId()))).toList();
    }

    /** Buses a parent may subscribe to: every bus, or only assigned ones when app.parents.can-subscribe-any-bus=false. */
    public List<Bus> subscribable(String userId) {
        if (props.parents() == null || props.parents().canSubscribeAnyBus()) {
            return buses.findAll();
        }
        List<String> assigned = users.findById(userId).map(User::getAssignedBusIds).orElse(List.of());
        return buses.findAllById(assigned).stream().toList();
    }

    /** Creates the subscription, or updates the target stop if the parent already follows this bus. */
    public SubscriptionDto upsert(String userId, SubscriptionRequest req) {
        Bus bus = buses.findById(req.busId()).orElseThrow(() -> ApiException.notFound("Bus"));
        if (subscribable(userId).stream().noneMatch(b -> b.getId().equals(bus.getId()))) {
            throw ApiException.forbidden("You can only subscribe to buses assigned to you");
        }
        String target = req.targetStopId() == null || req.targetStopId().isBlank() ? null : req.targetStopId();
        if (target != null && bus.getStops().stream().noneMatch(s -> s.getId().equals(target))) {
            throw ApiException.badRequest("Stop does not belong to this bus");
        }
        Subscription sub = subscriptions.findByUserIdAndBusId(userId, bus.getId())
                .orElseGet(() -> Subscription.builder().userId(userId).busId(bus.getId()).build());
        sub.setTargetStopId(target);
        return SubscriptionDto.of(subscriptions.save(sub), bus);
    }

    public void delete(String userId, String subscriptionId) {
        Subscription sub = subscriptions.findById(subscriptionId)
                .filter(s -> s.getUserId().equals(userId))
                .orElseThrow(() -> ApiException.notFound("Subscription"));
        subscriptions.delete(sub);
    }
}
