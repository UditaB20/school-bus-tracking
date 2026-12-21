package com.bustracking.server.dto;

import com.bustracking.server.model.BulletinUpdate;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record BulletinRequest(
        @Size(max = 120) String title,
        @NotBlank @Size(max = 1000) String message,
        BulletinUpdate.Type type,
        String busId) {}
