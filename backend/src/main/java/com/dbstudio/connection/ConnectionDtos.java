package com.dbstudio.connection;

import com.dbstudio.dialect.DbEngine;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.time.Instant;

public class ConnectionDtos {

    public record CreateConnectionRequest(
            @NotBlank String name,
            @NotNull DbEngine engine,
            @NotBlank String host,
            @Positive int port,
            @NotBlank String databaseName,
            @NotBlank String username,
            @NotNull String password,
            boolean ssl
    ) {
    }

    public record UpdateConnectionRequest(
            @NotBlank String name,
            @NotNull DbEngine engine,
            @NotBlank String host,
            @Positive int port,
            @NotBlank String databaseName,
            @NotBlank String username,
            String password, // null/blank = keep existing
            boolean ssl
    ) {
    }

    public record ConnectionResponse(
            Long id,
            String name,
            DbEngine engine,
            String host,
            int port,
            String databaseName,
            String username,
            boolean ssl,
            boolean builtIn,
            Instant createdAt,
            Instant updatedAt
    ) {
    }

    public record TestConnectionResult(boolean success, String message, long latencyMs) {
    }
}
