package com.dbstudio.repository;

import com.dbstudio.entity.SavedQuery;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface SavedQueryRepository extends JpaRepository<SavedQuery, Long> {
    List<SavedQuery> findByConnectionId(Long connectionId);
}
