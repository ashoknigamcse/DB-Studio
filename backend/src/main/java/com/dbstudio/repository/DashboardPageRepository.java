package com.dbstudio.repository;

import com.dbstudio.entity.DashboardPage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DashboardPageRepository extends JpaRepository<DashboardPage, Long> {
    List<DashboardPage> findByDashboardIdOrderBySortOrder(Long dashboardId);
}
