package com.dbstudio.admin;

import com.dbstudio.connection.LocalDatabaseProvisioner;
import com.dbstudio.dashboard.DashboardService;
import com.dbstudio.entity.Dashboard;
import com.dbstudio.entity.DashboardPage;
import com.dbstudio.entity.MetadataBackup;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.entity.SavedQuery;
import com.dbstudio.entity.SyncJob;
import com.dbstudio.entity.Widget;
import com.dbstudio.repository.DashboardPageRepository;
import com.dbstudio.repository.DashboardRepository;
import com.dbstudio.repository.MetadataBackupRepository;
import com.dbstudio.repository.SavedConnectionRepository;
import com.dbstudio.repository.SavedQueryRepository;
import com.dbstudio.repository.SyncJobRepository;
import com.dbstudio.repository.WidgetRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

@Service
public class AdminService {

    private static final int RETENTION_DAYS = 30;

    private final DashboardRepository dashboardRepository;
    private final DashboardPageRepository dashboardPageRepository;
    private final WidgetRepository widgetRepository;
    private final DashboardService dashboardService;
    private final SavedQueryRepository savedQueryRepository;
    private final SyncJobRepository syncJobRepository;
    private final SavedConnectionRepository connectionRepository;
    private final MetadataBackupRepository backupRepository;
    private final LocalDatabaseProvisioner localDatabaseProvisioner;
    private final ObjectMapper objectMapper;

    public AdminService(DashboardRepository dashboardRepository, DashboardPageRepository dashboardPageRepository,
                         WidgetRepository widgetRepository, DashboardService dashboardService,
                         SavedQueryRepository savedQueryRepository, SyncJobRepository syncJobRepository,
                         SavedConnectionRepository connectionRepository, MetadataBackupRepository backupRepository,
                         LocalDatabaseProvisioner localDatabaseProvisioner, ObjectMapper objectMapper) {
        this.dashboardRepository = dashboardRepository;
        this.dashboardPageRepository = dashboardPageRepository;
        this.widgetRepository = widgetRepository;
        this.dashboardService = dashboardService;
        this.savedQueryRepository = savedQueryRepository;
        this.syncJobRepository = syncJobRepository;
        this.connectionRepository = connectionRepository;
        this.backupRepository = backupRepository;
        this.localDatabaseProvisioner = localDatabaseProvisioner;
        this.objectMapper = objectMapper;
    }

    /** Everything a "reset" wipes, bundled into one JSON blob. Connection passwords stay encrypted at rest
     * exactly as they're stored normally - the backup is just another row in the same (already-encrypted-
     * at-the-field-level) database, not a new place plaintext credentials could leak from. */
    public record BackupPayload(
            List<SavedConnection> connections,
            List<Dashboard> dashboards,
            List<DashboardPage> pages,
            List<Widget> widgets,
            List<SavedQuery> savedQueries,
            List<SyncJob> syncJobs
    ) {
    }

    public record BackupSummary(Long id, Instant createdAt, Instant expiresAt, int dashboardCount, int connectionCount) {
    }

    /** Wipes DB Studio's own settings back to a blank slate: every dashboard (and its pages/widgets),
     * every saved query, every sync job, and every saved connection (local databases included) - NOT the
     * data inside any connection, only DB Studio's own record of it. Takes a full snapshot first (kept for
     * 30 days, restorable via restoreBackup) so the reset is undoable, then immediately re-provisions the
     * default local database afterward so the app is usable again without a restart. */
    @Transactional
    public void resetMetadata() {
        purgeExpired();
        saveBackup();
        for (Dashboard d : dashboardRepository.findAll()) {
            dashboardService.deleteDashboard(d.getId());
        }
        savedQueryRepository.deleteAll();
        syncJobRepository.deleteAll();
        connectionRepository.deleteAll();
        localDatabaseProvisioner.provisionIfMissing();
    }

    private void saveBackup() {
        BackupPayload payload = new BackupPayload(
                connectionRepository.findAll(),
                dashboardRepository.findAll(),
                dashboardPageRepository.findAll(),
                widgetRepository.findAll(),
                savedQueryRepository.findAll(),
                syncJobRepository.findAll());
        MetadataBackup backup = new MetadataBackup();
        Instant now = Instant.now();
        backup.setCreatedAt(now);
        backup.setExpiresAt(now.plus(RETENTION_DAYS, ChronoUnit.DAYS));
        backup.setDashboardCount(payload.dashboards().size());
        backup.setConnectionCount(payload.connections().size());
        backup.setPayloadJson(writeJson(payload));
        backupRepository.save(backup);
    }

    public List<BackupSummary> listBackups() {
        purgeExpired();
        return backupRepository.findAll().stream()
                .sorted((a, b) -> b.getCreatedAt().compareTo(a.getCreatedAt()))
                .map(b -> new BackupSummary(b.getId(), b.getCreatedAt(), b.getExpiresAt(), b.getDashboardCount(), b.getConnectionCount()))
                .collect(Collectors.toList());
    }

    /** Adds everything from a pre-reset snapshot back in - additive, not a rollback: whatever you've done
     * since the reset stays untouched. Every restored row gets a brand-new id (old ids could easily
     * collide with rows created after the reset), so all the cross-references between connections,
     * dashboards, pages, widgets, and sync jobs are rewritten to point at the new ids as they're
     * (re-)created, in dependency order. A restored connection that used to be the built-in local database
     * is folded into whichever one is built-in now instead of creating a second one, since only one is
     * ever supposed to exist. */
    @Transactional
    public void restoreBackup(Long backupId) {
        purgeExpired();
        MetadataBackup backup = backupRepository.findById(backupId)
                .orElseThrow(() -> new EntityNotFoundException("Backup not found or has expired: " + backupId));
        BackupPayload payload = readJson(backup.getPayloadJson());

        Map<Long, Long> connectionIdMap = new HashMap<>();
        Map<Long, Long> savedQueryIdMap = new HashMap<>();
        Map<Long, Long> dashboardIdMap = new HashMap<>();
        Map<Long, Long> pageIdMap = new HashMap<>();

        SavedConnection currentBuiltIn = connectionRepository.findFirstByBuiltInTrue();

        for (SavedConnection c : payload.connections()) {
            Long oldId = c.getId();
            if (c.isBuiltIn() && currentBuiltIn != null) {
                // Only one built-in connection is ever supposed to exist - fold this one into whichever is
                // built-in right now rather than duplicating it.
                connectionIdMap.put(oldId, currentBuiltIn.getId());
                continue;
            }
            c.setId(null);
            c.setBuiltIn(false);
            SavedConnection saved = connectionRepository.save(c);
            connectionIdMap.put(oldId, saved.getId());
        }

        for (SavedQuery q : payload.savedQueries()) {
            Long oldId = q.getId();
            q.setId(null);
            q.setConnectionId(connectionIdMap.get(q.getConnectionId()));
            SavedQuery saved = savedQueryRepository.save(q);
            savedQueryIdMap.put(oldId, saved.getId());
        }

        for (Dashboard d : payload.dashboards()) {
            Long oldId = d.getId();
            d.setId(null);
            d.setConnectionId(connectionIdMap.get(d.getConnectionId()));
            Dashboard saved = dashboardRepository.save(d);
            dashboardIdMap.put(oldId, saved.getId());
        }

        for (DashboardPage p : payload.pages()) {
            Long oldId = p.getId();
            p.setId(null);
            p.setDashboardId(dashboardIdMap.get(p.getDashboardId()));
            DashboardPage saved = dashboardPageRepository.save(p);
            pageIdMap.put(oldId, saved.getId());
        }

        for (Widget w : payload.widgets()) {
            w.setId(null);
            w.setDashboardId(dashboardIdMap.get(w.getDashboardId()));
            w.setPageId(w.getPageId() != null ? pageIdMap.get(w.getPageId()) : null);
            w.setSavedQueryId(w.getSavedQueryId() != null ? savedQueryIdMap.get(w.getSavedQueryId()) : null);
            w.setBlendSavedQueryId(w.getBlendSavedQueryId() != null ? savedQueryIdMap.get(w.getBlendSavedQueryId()) : null);
            widgetRepository.save(w);
        }

        for (SyncJob j : payload.syncJobs()) {
            j.setId(null);
            j.setSourceConnectionId(connectionIdMap.get(j.getSourceConnectionId()));
            j.setDestinationConnectionId(j.getDestinationConnectionId() != null ? connectionIdMap.get(j.getDestinationConnectionId()) : null);
            syncJobRepository.save(j);
        }
    }

    /** Runs daily; also called opportunistically before listing/restoring so expired backups never show up
     * even if the app happens to have been closed across the 30-day mark. */
    @Scheduled(cron = "0 0 3 * * *")
    public void purgeExpired() {
        List<MetadataBackup> expired = backupRepository.findByExpiresAtBefore(Instant.now());
        if (!expired.isEmpty()) {
            backupRepository.deleteAll(expired);
        }
    }

    private String writeJson(BackupPayload payload) {
        try {
            return objectMapper.writeValueAsString(payload);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to snapshot DB Studio's metadata: " + e.getMessage(), e);
        }
    }

    private BackupPayload readJson(String json) {
        try {
            return objectMapper.readValue(json, BackupPayload.class);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to read backup: " + e.getMessage(), e);
        }
    }
}
