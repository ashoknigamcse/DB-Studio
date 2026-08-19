package com.dbstudio.repository;

import com.dbstudio.entity.Widget;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface WidgetRepository extends JpaRepository<Widget, Long> {
    List<Widget> findByDashboardIdOrderBySortOrder(Long dashboardId);
    List<Widget> findByPageIdOrderBySortOrder(Long pageId);
    List<Widget> findByPageIdIsNullAndDashboardId(Long dashboardId);
}
