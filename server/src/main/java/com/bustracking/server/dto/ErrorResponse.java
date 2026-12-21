package com.bustracking.server.dto;

import java.time.Instant;
import java.util.Map;

public record ErrorResponse(int status, String error, String message, Map<String, String> fieldErrors, Instant timestamp) {}
