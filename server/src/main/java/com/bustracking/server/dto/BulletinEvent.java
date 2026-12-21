package com.bustracking.server.dto;

import com.bustracking.server.model.BulletinUpdate;

/** Pushed to /topic/updates. For DELETED, update holds only the id. */
public record BulletinEvent(Action action, BulletinUpdate update) {
    public enum Action { CREATED, UPDATED, DELETED }
}
