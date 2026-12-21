package com.bustracking.server.config;

import com.bustracking.server.model.Role;
import com.bustracking.server.repository.UserRepository;
import com.bustracking.server.service.AuthService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

/** Creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD if no admin exists yet. */
@Slf4j
@Component
@RequiredArgsConstructor
public class DataSeeder implements ApplicationRunner {
    private final AppProperties props;
    private final UserRepository users;
    private final AuthService authService;

    @Override
    public void run(ApplicationArguments args) {
        AppProperties.Seed seed = props.seed();
        if (users.existsByRole(Role.ADMIN)) return;
        if (seed == null || isBlank(seed.adminEmail()) || isBlank(seed.adminPassword())) {
            log.warn("No admin account exists. Set ADMIN_EMAIL and ADMIN_PASSWORD to create one on startup.");
            return;
        }
        String name = isBlank(seed.adminName()) ? "Administrator" : seed.adminName();
        authService.createUser(name, seed.adminEmail(), seed.adminPassword(), Role.ADMIN);
        log.info("Created initial admin account {}", seed.adminEmail());
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }
}
