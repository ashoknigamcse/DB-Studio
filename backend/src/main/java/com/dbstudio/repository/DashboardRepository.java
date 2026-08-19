package com.dbstudio.repository;

import com.dbstudio.entity.Dashboard;
import com.dbstudio.entity.Dashboard.Visibility;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DashboardRepository extends JpaRepository<Dashboard, Long> {
    List<Dashboard> findByConnectionId(Long connectionId);

    List<Dashboard> findByVisibility(Visibility visibility);
}
