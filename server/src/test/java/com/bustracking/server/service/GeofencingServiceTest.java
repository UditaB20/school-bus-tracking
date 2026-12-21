package com.bustracking.server.service;

import com.bustracking.server.config.AppProperties;
import com.bustracking.server.dto.AlertMessage;
import com.bustracking.server.model.Bus;
import com.bustracking.server.model.GeofenceAlertLog;
import com.bustracking.server.model.Stop;
import com.bustracking.server.model.Subscription;
import com.bustracking.server.repository.GeofenceAlertLogRepository;
import com.bustracking.server.repository.SubscriptionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class GeofencingServiceTest {
    private SubscriptionRepository subs;
    private GeofenceAlertLogRepository log;
    private SimpMessagingTemplate messaging;
    private GeofencingService service;
    private Bus bus;

    @BeforeEach
    void setUp() {
        subs = mock(SubscriptionRepository.class);
        log = mock(GeofenceAlertLogRepository.class);
        messaging = mock(SimpMessagingTemplate.class);
        AppProperties props = new AppProperties(null, null, new AppProperties.Geofence(200), null, null);
        service = new GeofencingService(subs, log, messaging, props);
        bus = Bus.builder().id("bus1").busNumber("12").currentTripId("trip1").stops(List.of(
                Stop.builder().id("a").name("Stop A").lat(12.9700).lng(77.5900).build(),
                Stop.builder().id("b").name("Stop B").lat(12.9790).lng(77.5900).build(),
                Stop.builder().id("c").name("Stop C").lat(12.9880).lng(77.5900).build())).build();
    }

    @Test
    void haversineMatchesKnownDistance() {
        // 0.009 degrees of latitude is about 1001 m
        assertThat(GeofencingService.haversineMeters(12.97, 77.59, 12.979, 77.59)).isCloseTo(1000.8, within(2.0));
        assertThat(GeofencingService.haversineMeters(1, 1, 1, 1)).isZero();
    }

    @Test
    void alertsParentWhoseTargetIsTheNextStop() {
        when(subs.findByBusIdAndTargetStopIdIn(eq("bus1"), eq(Set.of("b"))))
                .thenReturn(List.of(Subscription.builder().userId("u1").busId("bus1").targetStopId("b").build()));

        int sent = service.evaluate(bus, 12.9705, 77.5900); // ~55 m from Stop A

        assertThat(sent).isEqualTo(1);
        ArgumentCaptor<AlertMessage> alert = ArgumentCaptor.forClass(AlertMessage.class);
        verify(messaging).convertAndSend(eq("/topic/user/u1/alerts"), alert.capture());
        assertThat(alert.getValue().message()).isEqualTo("Bus 12 reached Stop A");
        assertThat(alert.getValue().targetStopName()).isEqualTo("Stop B");
    }

    @Test
    void doesNothingOutsideRadius() {
        assertThat(service.evaluate(bus, 12.9740, 77.5900)).isZero(); // ~450 m from both A and B
        verify(subs, never()).findByBusIdAndTargetStopIdIn(any(), anyCollection());
    }

    @Test
    void duplicateAlertInSameTripIsSuppressed() {
        when(subs.findByBusIdAndTargetStopIdIn(eq("bus1"), any()))
                .thenReturn(List.of(Subscription.builder().userId("u1").busId("bus1").targetStopId("b").build()));
        when(log.insert(any(GeofenceAlertLog.class))).thenThrow(new DuplicateKeyException("dup"));

        assertThat(service.evaluate(bus, 12.9700, 77.5900)).isZero();
        verify(messaging, never()).convertAndSend(any(String.class), any(Object.class));
    }

    @Test
    void noAlertsWithoutActiveTrip() {
        bus.setCurrentTripId(null);
        assertThat(service.evaluate(bus, 12.9700, 77.5900)).isZero();
    }
}
