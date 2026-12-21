package com.bustracking.server.security;

import com.bustracking.server.model.Role;
import com.bustracking.server.service.BusAccessService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.MessageDeliveryException;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Authenticates STOMP connections and enforces topic isolation.
 * <ul>
 *   <li>CONNECT must carry "Authorization: Bearer &lt;jwt&gt;" as a STOMP header.</li>
 *   <li>SUBSCRIBE is checked per destination (see {@link #canSubscribe}).</li>
 *   <li>SEND is only allowed to /app/bus.updateLocation, and only by drivers. Clients can never
 *       publish straight to /topic or /queue, so broadcasts can't be spoofed.</li>
 * </ul>
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class StompAuthChannelInterceptor implements ChannelInterceptor {

    private static final Pattern BUS_TOPIC = Pattern.compile("^/topic/bus/([A-Za-z0-9_-]+)$");
    private static final Pattern ALERT_TOPIC = Pattern.compile("^/topic/user/([A-Za-z0-9_-]+)/alerts$");
    public static final String LOCATION_DESTINATION = "/app/bus.updateLocation";

    private final JwtService jwtService;
    private final JwtAuthenticationConverter jwtConverter;
    private final BusAccessService busAccess;

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null || accessor.getCommand() == null) {
            return message;
        }
        StompCommand command = accessor.getCommand();
        switch (command) {
            case CONNECT, STOMP -> accessor.setUser(authenticate(accessor));
            case SUBSCRIBE -> {
                Principal user = requireUser(accessor);
                String dest = accessor.getDestination();
                if (!canSubscribe(user, dest)) {
                    log.debug("Denied subscribe of user {} to {}", user.getName(), dest);
                    throw new MessageDeliveryException("Not allowed to subscribe to " + dest);
                }
            }
            case SEND -> {
                Principal user = requireUser(accessor);
                String dest = accessor.getDestination();
                if (!LOCATION_DESTINATION.equals(dest) || CurrentUser.role(user) != Role.DRIVER) {
                    throw new MessageDeliveryException("Not allowed to send to " + dest);
                }
            }
            default -> { /* DISCONNECT, UNSUBSCRIBE, ACK... */ }
        }
        return message;
    }

    private AbstractAuthenticationToken authenticate(StompHeaderAccessor accessor) {
        String header = accessor.getFirstNativeHeader("Authorization");
        if (header == null) header = accessor.getFirstNativeHeader("authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            throw new MessageDeliveryException("Missing bearer token on STOMP CONNECT");
        }
        try {
            Jwt jwt = jwtService.decoder().decode(header.substring(7).trim());
            return jwtConverter.convert(jwt);
        } catch (JwtException e) {
            throw new MessageDeliveryException("Invalid or expired token");
        }
    }

    private Principal requireUser(StompHeaderAccessor accessor) {
        Principal user = accessor.getUser();
        if (user == null) throw new MessageDeliveryException("Not authenticated");
        return user;
    }

    boolean canSubscribe(Principal user, String dest) {
        if (dest == null) return false;
        Role role = CurrentUser.role(user);
        String userId = user.getName();
        if (dest.equals("/topic/updates")) return true;
        if (dest.equals("/user/queue/errors")) return true;
        if (dest.startsWith("/topic/admin/")) return role == Role.ADMIN;
        Matcher bus = BUS_TOPIC.matcher(dest);
        if (bus.matches()) return busAccess.canView(userId, role, bus.group(1));
        Matcher alerts = ALERT_TOPIC.matcher(dest);
        if (alerts.matches()) return alerts.group(1).equals(userId);
        return false;
    }
}
