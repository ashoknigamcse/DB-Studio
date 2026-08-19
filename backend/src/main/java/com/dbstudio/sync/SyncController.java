package com.dbstudio.sync;

import com.dbstudio.sync.SyncDtos.SyncJobResponse;
import com.dbstudio.sync.SyncDtos.SyncRequest;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
public class SyncController {

    private final SyncService syncService;

    public SyncController(SyncService syncService) {
        this.syncService = syncService;
    }

    @GetMapping("/api/sync/jobs")
    public List<SyncJobResponse> listJobs() {
        return syncService.listJobs();
    }

    @PostMapping("/api/sync/run")
    public List<SyncJobResponse> run(@Valid @RequestBody SyncRequest req) {
        return syncService.sync(req);
    }

    @PostMapping("/api/sync/jobs/{id}/rerun")
    public SyncJobResponse rerun(@PathVariable Long id) {
        return syncService.rerun(id);
    }

    @DeleteMapping("/api/sync/jobs/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        syncService.delete(id);
    }
}
