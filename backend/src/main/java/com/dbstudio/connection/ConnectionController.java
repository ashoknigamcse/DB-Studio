package com.dbstudio.connection;

import com.dbstudio.connection.ConnectionDtos.ConnectionResponse;
import com.dbstudio.connection.ConnectionDtos.CreateConnectionRequest;
import com.dbstudio.connection.ConnectionDtos.TestConnectionResult;
import com.dbstudio.connection.ConnectionDtos.UpdateConnectionRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class ConnectionController {

    private final ConnectionService connectionService;
    private final ActiveConnectionContext activeConnectionContext;

    public ConnectionController(ConnectionService connectionService, ActiveConnectionContext activeConnectionContext) {
        this.connectionService = connectionService;
        this.activeConnectionContext = activeConnectionContext;
    }

    @GetMapping("/api/connections")
    public List<ConnectionResponse> list() {
        return connectionService.listAll();
    }

    /** Every embedded H2 connection - the valid Sync destinations, for that page's destination picker. */
    @GetMapping("/api/connections/local")
    public List<ConnectionResponse> listLocal() {
        return connectionService.listLocalDatabases();
    }

    @GetMapping("/api/connections/{id}")
    public ConnectionResponse get(@PathVariable Long id) {
        return connectionService.get(id);
    }

    @PostMapping("/api/connections")
    @ResponseStatus(HttpStatus.CREATED)
    public ConnectionResponse create(@Valid @RequestBody CreateConnectionRequest req) {
        return connectionService.create(req);
    }

    @PutMapping("/api/connections/{id}")
    public ConnectionResponse update(@PathVariable Long id, @Valid @RequestBody UpdateConnectionRequest req) {
        return connectionService.update(id, req);
    }

    @DeleteMapping("/api/connections/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        if (id.equals(activeConnectionContext.getActiveConnectionId())) {
            activeConnectionContext.setActiveConnectionId(null);
        }
        connectionService.delete(id);
    }

    @PostMapping("/api/connections/{id}/test")
    public TestConnectionResult test(@PathVariable Long id) {
        return connectionService.test(id);
    }

    @PostMapping("/api/connections/test")
    public TestConnectionResult testTransient(@Valid @RequestBody CreateConnectionRequest req) {
        return connectionService.testTransient(req);
    }

    @PostMapping("/api/connections/{id}/activate")
    public void activate(@PathVariable Long id) {
        connectionService.get(id); // 404s if missing
        activeConnectionContext.setActiveConnectionId(id);
    }

    @GetMapping("/api/connections/active")
    public ActiveConnectionResponse getActive() {
        Long id = activeConnectionContext.getActiveConnectionId();
        return new ActiveConnectionResponse(id, id != null ? connectionService.get(id) : null);
    }

    public record ActiveConnectionResponse(Long id, ConnectionResponse connection) {
    }
}
