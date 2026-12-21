package com.bustracking.server.model;

public enum Role {
    ADMIN, PARENT, DRIVER;

    public String authority() {
        return "ROLE_" + name();
    }
}
