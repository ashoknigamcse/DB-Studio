package com.dbstudio.connection;

import com.dbstudio.connection.ConnectionDtos.ConnectionResponse;
import com.dbstudio.connection.ConnectionDtos.CreateConnectionRequest;
import com.dbstudio.connection.ConnectionDtos.TestConnectionResult;
import com.dbstudio.connection.ConnectionDtos.UpdateConnectionRequest;
import com.dbstudio.dialect.DbDialect;
import com.dbstudio.dialect.DialectFactory;
import com.dbstudio.dialect.DbEngine;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.repository.SavedConnectionRepository;
import com.dbstudio.security.CredentialEncryptionService;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class ConnectionService {

    private static final int CONNECT_TIMEOUT_SECONDS = 5;

    private final SavedConnectionRepository repository;
    private final CredentialEncryptionService encryptionService;
    private final DialectFactory dialectFactory;

    public ConnectionService(SavedConnectionRepository repository,
                              CredentialEncryptionService encryptionService,
                              DialectFactory dialectFactory) {
        this.repository = repository;
        this.encryptionService = encryptionService;
        this.dialectFactory = dialectFactory;
    }

    public List<ConnectionResponse> listAll() {
        return repository.findAll().stream().map(this::toResponse).collect(Collectors.toList());
    }

    public ConnectionResponse get(Long id) {
        return toResponse(findEntity(id));
    }

    public ConnectionResponse create(CreateConnectionRequest req) {
        SavedConnection entity = new SavedConnection();
        entity.setName(req.name());
        entity.setEngine(req.engine());
        if (req.engine() == DbEngine.H2) {
            // Embedded H2 has no real host/port/credentials - whatever the form sent for those is only
            // there to satisfy the DTO's @NotBlank/@Positive validation, not meant to be used. Each local
            // database gets its own file, named from the connection's own name so multiple local databases
            // (one per project/workspace, say) don't collide with each other or with the built-in one.
            entity.setHost("embedded");
            entity.setPort(0);
            entity.setDatabaseName(embeddedFilePath(req.name()));
            entity.setUsername("sa");
            entity.setEncryptedPassword(encryptionService.encrypt(""));
            entity.setSsl(false);
        } else {
            entity.setHost(req.host());
            entity.setPort(req.port());
            entity.setDatabaseName(req.databaseName());
            entity.setUsername(req.username());
            entity.setEncryptedPassword(encryptionService.encrypt(req.password()));
            entity.setSsl(req.ssl());
        }
        return toResponse(repository.save(entity));
    }

    /** ./data/local-<slugified-name>-<timestamp> - the timestamp suffix is just cheap uniqueness (two
     * local databases named the same thing, or created back-to-back, still get distinct files) rather than
     * anything meaningful on its own. */
    private String embeddedFilePath(String name) {
        String slug = name.toLowerCase().replaceAll("[^a-z0-9]+", "-").replaceAll("(^-+|-+$)", "");
        if (slug.isBlank()) slug = "db";
        return "./data/local-" + slug + "-" + System.currentTimeMillis();
    }

    public ConnectionResponse update(Long id, UpdateConnectionRequest req) {
        SavedConnection entity = findEntity(id);
        entity.setName(req.name());
        // An embedded H2 connection's file path is fixed at creation time - letting an edit change engine/
        // host/port/database/credentials here would either corrupt which file it points at or turn it into
        // a host/port connection that doesn't actually exist, so only the display name is editable for one.
        if (entity.getEngine() != DbEngine.H2) {
            entity.setEngine(req.engine());
            entity.setHost(req.host());
            entity.setPort(req.port());
            entity.setDatabaseName(req.databaseName());
            entity.setUsername(req.username());
            if (req.password() != null && !req.password().isBlank()) {
                entity.setEncryptedPassword(encryptionService.encrypt(req.password()));
            }
            entity.setSsl(req.ssl());
        }
        entity.setUpdatedAt(Instant.now());
        return toResponse(repository.save(entity));
    }

    public void delete(Long id) {
        SavedConnection entity = findEntity(id);
        if (entity.isBuiltIn()) {
            throw new IllegalStateException("The built-in local database connection cannot be deleted");
        }
        repository.deleteById(id);
    }

    public TestConnectionResult test(Long id) {
        SavedConnection entity = findEntity(id);
        return testWithCredentials(entity, decryptPassword(entity));
    }

    public TestConnectionResult testTransient(CreateConnectionRequest req) {
        SavedConnection stub = new SavedConnection();
        stub.setEngine(req.engine());
        stub.setHost(req.host());
        stub.setPort(req.port());
        stub.setDatabaseName(req.databaseName());
        stub.setUsername(req.username());
        stub.setSsl(req.ssl());
        return testWithCredentials(stub, req.password());
    }

    private TestConnectionResult testWithCredentials(SavedConnection entity, String password) {
        long start = System.currentTimeMillis();
        DbDialect dialect = dialectFactory.get(entity.getEngine());
        String url = dialect.buildJdbcUrl(entity.getHost(), entity.getPort(), entity.getDatabaseName(), entity.isSsl());
        try {
            DriverManager.setLoginTimeout(CONNECT_TIMEOUT_SECONDS);
            try (Connection conn = DriverManager.getConnection(url, entity.getUsername(), password)) {
                conn.createStatement().execute(dialect.validationQuery());
                long latency = System.currentTimeMillis() - start;
                return new TestConnectionResult(true, "Connected successfully", latency);
            }
        } catch (SQLException e) {
            return new TestConnectionResult(false, e.getMessage(), System.currentTimeMillis() - start);
        }
    }

    /** Opens a live JDBC connection for a saved connection. Caller is responsible for closing it. */
    public Connection openConnection(Long id) {
        SavedConnection entity = findEntity(id);
        DbDialect dialect = dialectFactory.get(entity.getEngine());
        String url = dialect.buildJdbcUrl(entity.getHost(), entity.getPort(), entity.getDatabaseName(), entity.isSsl());
        try {
            DriverManager.setLoginTimeout(CONNECT_TIMEOUT_SECONDS);
            return DriverManager.getConnection(url, entity.getUsername(), decryptPassword(entity));
        } catch (SQLException e) {
            throw new IllegalStateException("Unable to connect: " + e.getMessage(), e);
        }
    }

    /** Opens a connection to the engine's maintenance database (e.g. "postgres"), for create/drop-database DDL. */
    public Connection openMaintenanceConnection(Long id) {
        SavedConnection entity = findEntity(id);
        DbDialect dialect = dialectFactory.get(entity.getEngine());
        String url = dialect.buildJdbcUrl(entity.getHost(), entity.getPort(), dialect.maintenanceDatabase(), entity.isSsl());
        try {
            DriverManager.setLoginTimeout(CONNECT_TIMEOUT_SECONDS);
            return DriverManager.getConnection(url, entity.getUsername(), decryptPassword(entity));
        } catch (SQLException e) {
            throw new IllegalStateException("Unable to connect: " + e.getMessage(), e);
        }
    }

    public SavedConnection findEntity(Long id) {
        return repository.findById(id).orElseThrow(() -> new EntityNotFoundException("Connection not found: " + id));
    }

    /** The default sync destination when a job doesn't specify one of its own (e.g. jobs created before
     * multiple local databases were supported) - the original auto-provisioned local H2 connection. */
    public Long localDatabaseConnectionId() {
        SavedConnection local = repository.findFirstByBuiltInTrue();
        if (local == null) {
            throw new IllegalStateException("Local database connection has not been provisioned yet");
        }
        return local.getId();
    }

    /** Every embedded H2 connection (the built-in one plus any the user has created) - these are the only
     * valid Sync destinations, and the only rows the "clear data" action should ever target. */
    public List<ConnectionResponse> listLocalDatabases() {
        return repository.findAll().stream()
                .filter(c -> c.getEngine() == DbEngine.H2)
                .map(this::toResponse)
                .collect(Collectors.toList());
    }

    private String decryptPassword(SavedConnection entity) {
        return encryptionService.decrypt(entity.getEncryptedPassword());
    }

    private ConnectionResponse toResponse(SavedConnection e) {
        return new ConnectionResponse(e.getId(), e.getName(), e.getEngine(), e.getHost(), e.getPort(),
                e.getDatabaseName(), e.getUsername(), e.isSsl(), e.isBuiltIn(), e.getCreatedAt(), e.getUpdatedAt());
    }
}
