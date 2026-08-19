package com.dbstudio.sync;

import java.time.Instant;
import java.util.List;

public class SyncDtos {

    /** tables=null or empty means "sync all tables in the schema". destinationConnectionId=null means
     * "use the default (built-in) local database", for callers that don't care which one. */
    public record SyncRequest(Long sourceConnectionId, String sourceSchema, List<String> tables, Long destinationConnectionId) {
    }

    public record SyncJobResponse(
            Long id,
            Long sourceConnectionId,
            String sourceConnectionName,
            String sourceSchema,
            String sourceTable,
            Long destinationConnectionId,
            String destinationConnectionName,
            String destinationTable,
            Instant lastSyncedAt,
            Long lastRowCount,
            String lastError,
            Instant createdAt
    ) {
    }
}
