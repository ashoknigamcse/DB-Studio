package com.dbstudio.repository;

import com.dbstudio.entity.MetadataBackup;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;

public interface MetadataBackupRepository extends JpaRepository<MetadataBackup, Long> {
    List<MetadataBackup> findByExpiresAtBefore(Instant cutoff);
}
