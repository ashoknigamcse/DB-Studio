package com.dbstudio.admin;

import com.dbstudio.admin.AdminService.BackupSummary;
import com.dbstudio.connection.ActiveConnectionContext;
import com.dbstudio.security.PasswordVerificationService;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class AdminController {

    private final AdminService adminService;
    private final ActiveConnectionContext activeConnectionContext;
    private final PasswordVerificationService passwordVerificationService;

    public AdminController(AdminService adminService, ActiveConnectionContext activeConnectionContext,
                            PasswordVerificationService passwordVerificationService) {
        this.adminService = adminService;
        this.activeConnectionContext = activeConnectionContext;
        this.passwordVerificationService = passwordVerificationService;
    }

    public record ResetRequest(String password) {
    }

    /** Destructive: caller must re-enter their own password - a human-check gate on top of the "type
     * RESET" confirm dialog already in the UI. Wipes every dashboard, saved query, sync job, and saved
     * connection DB Studio knows about - not the data inside any external database, just DB Studio's own
     * settings/records of it. A full snapshot is taken first and kept for 30 days (see /api/admin/backups),
     * so this is undoable rather than permanently destructive. */
    @PostMapping("/api/admin/reset")
    public void resetMetadata(@RequestBody ResetRequest req) {
        passwordVerificationService.verifyCurrentUserPassword(req.password());
        adminService.resetMetadata();
        activeConnectionContext.setActiveConnectionId(null);
    }

    /** Every reset snapshot still within its 30-day retention window, newest first. */
    @GetMapping("/api/admin/backups")
    public List<BackupSummary> listBackups() {
        return adminService.listBackups();
    }

    public record RestoreRequest(String password) {
    }

    /** Adds a pre-reset snapshot's dashboards/connections/etc. back in (additive - doesn't touch anything
     * created since the reset). Same password human-check as the reset itself. */
    @PostMapping("/api/admin/backups/{id}/restore")
    public void restoreBackup(@PathVariable Long id, @RequestBody RestoreRequest req) {
        passwordVerificationService.verifyCurrentUserPassword(req.password());
        adminService.restoreBackup(id);
    }
}
