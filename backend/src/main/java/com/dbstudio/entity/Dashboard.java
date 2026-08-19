package com.dbstudio.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "dashboard")
public class Dashboard {

    /** PRIVATE (default) requires login, same as everything else in DB Studio. PUBLIC additionally serves
     * this dashboard - live-querying its real data source - through the unauthenticated /api/public/**
     * endpoints and the public gallery on the login page. Every dashboard starts PRIVATE; going PUBLIC is
     * always an explicit, visible opt-in from the dashboard's own properties, never a side effect. */
    public enum Visibility {
        PRIVATE, PUBLIC
    }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "connection_id", nullable = false)
    private Long connectionId;

    @Column(nullable = false)
    private String name;

    /** Not DB-level NOT NULL on purpose: this column was added after dashboards already existed in some
     * installs, and Hibernate's ddl-auto=update ALTER TABLE ADD COLUMN ... NOT NULL fails against a table
     * with existing rows (no value to backfill). A legacy row can therefore be null here; every read path
     * (DashboardService.toResponse, requirePublicDashboard) treats null the same as PRIVATE. */
    @Enumerated(EnumType.STRING)
    private Visibility visibility = Visibility.PRIVATE;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    /** JSON-encoded theme settings (background/accent color, font family) - opaque to the backend. */
    @Lob
    @Column(name = "theme_json")
    private String themeJson;

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getConnectionId() {
        return connectionId;
    }

    public void setConnectionId(Long connectionId) {
        this.connectionId = connectionId;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public Visibility getVisibility() {
        return visibility;
    }

    public void setVisibility(Visibility visibility) {
        this.visibility = visibility;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(Instant updatedAt) {
        this.updatedAt = updatedAt;
    }

    public String getThemeJson() {
        return themeJson;
    }

    public void setThemeJson(String themeJson) {
        this.themeJson = themeJson;
    }
}
