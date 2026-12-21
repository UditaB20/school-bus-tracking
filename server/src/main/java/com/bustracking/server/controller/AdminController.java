package com.bustracking.server.controller;

import com.bustracking.server.dto.AdminDtos.AssignBusRequest;
import com.bustracking.server.dto.AdminDtos.BusRequest;
import com.bustracking.server.dto.AdminDtos.CreateUserRequest;
import com.bustracking.server.dto.BulletinRequest;
import com.bustracking.server.dto.RouteUpdateRequest;
import com.bustracking.server.dto.UserDto;
import com.bustracking.server.model.BulletinUpdate;
import com.bustracking.server.model.Bus;
import com.bustracking.server.model.Role;
import com.bustracking.server.security.CurrentUser;
import com.bustracking.server.service.AuthService;
import com.bustracking.server.service.BulletinService;
import com.bustracking.server.service.BusService;
import com.bustracking.server.service.UserAdminService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;
import java.util.Map;

/** Admin command center API. Guarded by URL rule and method security. */
@RestController
@RequestMapping("/api/admin")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminController {
    private final UserAdminService userAdmin;
    private final AuthService authService;
    private final BusService busService;
    private final BulletinService bulletinService;

    // ---- Users ----

    @GetMapping("/users")
    public Map<Role, List<UserDto>> users() {
        return userAdmin.groupedByRole();
    }

    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    public UserDto createUser(@Valid @RequestBody CreateUserRequest req) {
        return UserDto.from(authService.createUser(req.name(), req.email(), req.password(), req.role()));
    }

    @DeleteMapping("/users/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(@PathVariable String id, Principal principal) {
        userAdmin.delete(id, CurrentUser.id(principal));
    }

    // ---- Buses ----

    @GetMapping("/buses")
    public List<Bus> buses() {
        return busService.all();
    }

    @GetMapping("/buses/active")
    public List<Bus> activeBuses() {
        return busService.active();
    }

    @PostMapping("/buses")
    @ResponseStatus(HttpStatus.CREATED)
    public Bus createBus(@Valid @RequestBody BusRequest req) {
        return busService.create(req);
    }

    @PutMapping("/buses/{id}")
    public Bus updateBus(@PathVariable String id, @Valid @RequestBody BusRequest req) {
        return busService.update(id, req);
    }

    @DeleteMapping("/buses/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteBus(@PathVariable String id) {
        busService.delete(id);
    }

    @PutMapping("/buses/{id}/route")
    public Bus updateRoute(@PathVariable String id, @Valid @RequestBody RouteUpdateRequest req) {
        return busService.updateRoute(id, req);
    }

    @PostMapping("/assign-bus")
    public UserDto assignBus(@Valid @RequestBody AssignBusRequest req) {
        return UserDto.from(busService.assignParent(req.parentId(), req.busId()));
    }

    @PostMapping("/unassign-bus")
    public UserDto unassignBus(@Valid @RequestBody AssignBusRequest req) {
        return UserDto.from(busService.unassignParent(req.parentId(), req.busId()));
    }

    // ---- Bulletin ----

    @PostMapping("/updates")
    @ResponseStatus(HttpStatus.CREATED)
    public BulletinUpdate createUpdate(@Valid @RequestBody BulletinRequest req, Principal principal) {
        return bulletinService.create(req, CurrentUser.id(principal));
    }

    @PutMapping("/updates/{id}")
    public BulletinUpdate editUpdate(@PathVariable String id, @Valid @RequestBody BulletinRequest req) {
        return bulletinService.update(id, req);
    }

    @DeleteMapping("/updates/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUpdate(@PathVariable String id) {
        bulletinService.delete(id);
    }
}
