package com.dbstudio.repository;

import com.dbstudio.entity.SavedConnection;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SavedConnectionRepository extends JpaRepository<SavedConnection, Long> {
    boolean existsByBuiltInTrue();
    SavedConnection findFirstByBuiltInTrue();
}
