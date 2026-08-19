package com.dbstudio.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "sync_job")
public class SyncJob {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "source_connection_id", nullable = false)
    private Long sourceConnectionId;

    /** Which local H2 connection this job copies into - nullable so existing rows created before multiple
     * local databases were supported keep working (SyncService falls back to the original built-in one). */
    @Column(name = "destination_connection_id")
    private Long destinationConnectionId;

    @Column(name = "source_schema")
    private String sourceSchema;

    @Column(name = "source_table", nullable = false)
    private String sourceTable;

    @Column(name = "destination_table", nullable = false)
    private String destinationTable;

    @Column(name = "last_synced_at")
    private Instant lastSyncedAt;

    @Column(name = "last_row_count")
    private Long lastRowCount;

    @Column(name = "last_error", length = 2000)
    private String lastError;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getSourceConnectionId() {
        return sourceConnectionId;
    }

    public void setSourceConnectionId(Long sourceConnectionId) {
        this.sourceConnectionId = sourceConnectionId;
    }

    public Long getDestinationConnectionId() {
        return destinationConnectionId;
    }

    public void setDestinationConnectionId(Long destinationConnectionId) {
        this.destinationConnectionId = destinationConnectionId;
    }

    public String getSourceSchema() {
        return sourceSchema;
    }

    public void setSourceSchema(String sourceSchema) {
        this.sourceSchema = sourceSchema;
    }

    public String getSourceTable() {
        return sourceTable;
    }

    public void setSourceTable(String sourceTable) {
        this.sourceTable = sourceTable;
    }

    public String getDestinationTable() {
        return destinationTable;
    }

    public void setDestinationTable(String destinationTable) {
        this.destinationTable = destinationTable;
    }

    public Instant getLastSyncedAt() {
        return lastSyncedAt;
    }

    public void setLastSyncedAt(Instant lastSyncedAt) {
        this.lastSyncedAt = lastSyncedAt;
    }

    public Long getLastRowCount() {
        return lastRowCount;
    }

    public void setLastRowCount(Long lastRowCount) {
        this.lastRowCount = lastRowCount;
    }

    public String getLastError() {
        return lastError;
    }

    public void setLastError(String lastError) {
        this.lastError = lastError;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }
}
