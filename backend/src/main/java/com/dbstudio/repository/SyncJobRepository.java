package com.dbstudio.repository;

import com.dbstudio.entity.SyncJob;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SyncJobRepository extends JpaRepository<SyncJob, Long> {
    List<SyncJob> findBySourceConnectionId(Long sourceConnectionId);
    Optional<SyncJob> findBySourceConnectionIdAndSourceSchemaAndSourceTableAndDestinationConnectionId(
            Long sourceConnectionId, String sourceSchema, String sourceTable, Long destinationConnectionId);
}
