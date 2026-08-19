package com.dbstudio.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;

import java.time.Instant;

/** A full snapshot of DB Studio's own metadata, taken automatically right before a "Reset DB Studio
 * metadata" wipe - lets that action be undone (see AdminService.restoreBackup) instead of being
 * permanently destructive, for 30 days after the reset. */
@Entity
@Table(name = "metadata_backup")
public class MetadataBackup {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "expires_at", nullable = false)
    private Instant expiresAt;

    /** JSON-encoded AdminService.BackupPayload - every dashboard/page/widget/saved query/sync job/
     * connection that existed at the moment of the reset. */
    @Lob
    @Column(name = "payload_json", nullable = false)
    private String payloadJson;

    @Column(name = "dashboard_count", nullable = false)
    private int dashboardCount;

    @Column(name = "connection_count", nullable = false)
    private int connectionCount;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getExpiresAt() {
        return expiresAt;
    }

    public void setExpiresAt(Instant expiresAt) {
        this.expiresAt = expiresAt;
    }

    public String getPayloadJson() {
        return payloadJson;
    }

    public void setPayloadJson(String payloadJson) {
        this.payloadJson = payloadJson;
    }

    public int getDashboardCount() {
        return dashboardCount;
    }

    public void setDashboardCount(int dashboardCount) {
        this.dashboardCount = dashboardCount;
    }

    public int getConnectionCount() {
        return connectionCount;
    }

    public void setConnectionCount(int connectionCount) {
        this.connectionCount = connectionCount;
    }
}
