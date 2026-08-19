package com.dbstudio.dataimport;

import com.dbstudio.dataimport.ImportModels.JobStatus;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;

class ImportJob {
    final String id;
    volatile JobStatus status = JobStatus.RUNNING;
    final AtomicLong processedRows = new AtomicLong();
    final AtomicLong insertedRows = new AtomicLong();
    final AtomicLong errorRows = new AtomicLong();
    final List<String> sampleErrors = new CopyOnWriteArrayList<>();
    volatile String failureMessage;
    final long startedAt = System.currentTimeMillis();
    volatile long finishedAt = -1;

    ImportJob(String id) {
        this.id = id;
    }

    void addError(String message) {
        errorRows.incrementAndGet();
        if (sampleErrors.size() < 20) {
            sampleErrors.add(message);
        }
    }

    long elapsedMs() {
        long end = finishedAt > 0 ? finishedAt : System.currentTimeMillis();
        return end - startedAt;
    }
}
