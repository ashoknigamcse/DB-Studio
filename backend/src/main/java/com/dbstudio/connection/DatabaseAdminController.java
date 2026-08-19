package com.dbstudio.connection;

import com.dbstudio.security.PasswordVerificationService;
import jakarta.validation.constraints.NotBlank;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class DatabaseAdminController {

    private final DatabaseAdminService databaseAdminService;
    private final PasswordVerificationService passwordVerificationService;

    public DatabaseAdminController(DatabaseAdminService databaseAdminService, PasswordVerificationService passwordVerificationService) {
        this.databaseAdminService = databaseAdminService;
        this.passwordVerificationService = passwordVerificationService;
    }

    public record CreateDatabaseRequest(@NotBlank String databaseName) {
    }

    @PostMapping("/api/connections/{connectionId}/databases")
    @ResponseStatus(HttpStatus.CREATED)
    public void create(@PathVariable Long connectionId, @RequestBody CreateDatabaseRequest req) {
        databaseAdminService.createDatabase(connectionId, req.databaseName());
    }

    /** Destructive: caller must pass confirm=true. */
    @DeleteMapping("/api/connections/{connectionId}/databases/{databaseName}")
    public void drop(@PathVariable Long connectionId, @PathVariable String databaseName,
                      @RequestParam(defaultValue = "false") boolean confirm) {
        if (!confirm) {
            throw new IllegalArgumentException("Dropping a database requires confirm=true");
        }
        databaseAdminService.dropDatabase(connectionId, databaseName);
    }

    public record ClearDataResult(int tablesDropped) {
    }

    public record ClearDataRequest(String password) {
    }

    /** Destructive: caller must re-enter their own password - a human-check gate on top of the confirm
     * dialog already in the UI. Drops every table in the connection - "clean the local database" from the
     * Connections page. */
    @PostMapping("/api/connections/{connectionId}/clear-data")
    public ClearDataResult clearData(@PathVariable Long connectionId, @RequestBody ClearDataRequest req) {
        passwordVerificationService.verifyCurrentUserPassword(req.password());
        return new ClearDataResult(databaseAdminService.clearAllTables(connectionId));
    }
}
