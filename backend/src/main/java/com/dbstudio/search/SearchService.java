package com.dbstudio.search;

import com.dbstudio.entity.SavedConnection;
import com.dbstudio.entity.SavedQuery;
import com.dbstudio.repository.DashboardRepository;
import com.dbstudio.repository.SavedConnectionRepository;
import com.dbstudio.repository.SavedQueryRepository;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/** Backs the global search box in the top bar - a simple case-insensitive "contains" match by name across
 * the few kinds of named things DB Studio has (connections, dashboards, saved queries), not a full-text
 * search over any actual data. Nav tabs themselves are matched client-side (see GlobalSearch.tsx) since
 * that list is static and doesn't need a round-trip. */
@Service
public class SearchService {

    private static final int MAX_RESULTS_PER_TYPE = 8;

    private final SavedConnectionRepository connectionRepository;
    private final DashboardRepository dashboardRepository;
    private final SavedQueryRepository savedQueryRepository;

    public SearchService(SavedConnectionRepository connectionRepository, DashboardRepository dashboardRepository,
                          SavedQueryRepository savedQueryRepository) {
        this.connectionRepository = connectionRepository;
        this.dashboardRepository = dashboardRepository;
        this.savedQueryRepository = savedQueryRepository;
    }

    public record SearchResult(String type, Long id, String label, String subtitle, Long connectionId) {
    }

    public List<SearchResult> search(String q) {
        if (q == null || q.isBlank()) {
            return List.of();
        }
        String needle = q.trim().toLowerCase();
        List<SearchResult> results = new ArrayList<>();

        List<SavedConnection> connections = connectionRepository.findAll();
        Map<Long, String> connectionNames = connections.stream()
                .collect(Collectors.toMap(SavedConnection::getId, SavedConnection::getName));

        connections.stream()
                .filter(c -> c.getName().toLowerCase().contains(needle))
                .limit(MAX_RESULTS_PER_TYPE)
                .forEach(c -> results.add(new SearchResult("connection", c.getId(), c.getName(), c.getEngine().toString(), c.getId())));

        dashboardRepository.findAll().stream()
                .filter(d -> d.getName().toLowerCase().contains(needle))
                .limit(MAX_RESULTS_PER_TYPE)
                .forEach(d -> results.add(new SearchResult("dashboard", d.getId(), d.getName(),
                        connectionNames.getOrDefault(d.getConnectionId(), "Unknown connection"), d.getConnectionId())));

        savedQueryRepository.findAll().stream()
                .filter(sq -> sq.getName().toLowerCase().contains(needle))
                .limit(MAX_RESULTS_PER_TYPE)
                .forEach(sq -> results.add(new SearchResult("query", sq.getId(), sq.getName(),
                        connectionNames.getOrDefault(sq.getConnectionId(), "Unknown connection"), sq.getConnectionId())));

        return results;
    }
}
