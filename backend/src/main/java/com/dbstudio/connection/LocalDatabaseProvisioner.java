package com.dbstudio.connection;

import com.dbstudio.dialect.DbEngine;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.repository.SavedConnectionRepository;
import com.dbstudio.security.CredentialEncryptionService;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

/** Creates the built-in "Local Database" connection (embedded H2 file, separate from the
 * app's own metadata store) on first startup, so sync destinations always have somewhere to land. */
@Component
public class LocalDatabaseProvisioner implements CommandLineRunner {

    public static final String LOCAL_DB_FILE = "./data/dbstudio-local";

    private final SavedConnectionRepository repository;
    private final CredentialEncryptionService encryptionService;

    public LocalDatabaseProvisioner(SavedConnectionRepository repository, CredentialEncryptionService encryptionService) {
        this.repository = repository;
        this.encryptionService = encryptionService;
    }

    @Override
    public void run(String... args) {
        provisionIfMissing();
    }

    /** Also called after an admin "reset DB Studio metadata" wipes every connection, so the app doesn't
     * need a restart to have a sync destination again. */
    public void provisionIfMissing() {
        if (repository.existsByBuiltInTrue()) {
            return;
        }
        SavedConnection local = new SavedConnection();
        local.setName("Local Database");
        local.setEngine(DbEngine.H2);
        local.setHost("embedded");
        local.setPort(0);
        local.setDatabaseName(LOCAL_DB_FILE);
        local.setUsername("sa");
        local.setEncryptedPassword(encryptionService.encrypt(""));
        local.setSsl(false);
        local.setBuiltIn(true);
        repository.save(local);
    }
}
