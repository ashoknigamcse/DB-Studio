package com.dbstudio.querybuilder;

import com.dbstudio.querybuilder.QueryBuilderModels.GeneratedSql;
import com.dbstudio.querybuilder.QueryBuilderModels.QuerySpec;
import com.dbstudio.querybuilder.QueryBuilderModels.SaveQueryRequest;
import com.dbstudio.querybuilder.QueryBuilderModels.SavedQueryResponse;
import com.dbstudio.sql.SqlExecutionService;
import com.dbstudio.sql.SqlModels.SqlExecutionResult;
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
public class QueryBuilderController {

    private final QueryBuilderService queryBuilderService;
    private final SavedQueryService savedQueryService;
    private final SqlExecutionService sqlExecutionService;

    public QueryBuilderController(QueryBuilderService queryBuilderService, SavedQueryService savedQueryService,
                                   SqlExecutionService sqlExecutionService) {
        this.queryBuilderService = queryBuilderService;
        this.savedQueryService = savedQueryService;
        this.sqlExecutionService = sqlExecutionService;
    }

    @PostMapping("/api/connections/{connectionId}/query-builder/generate-sql")
    public GeneratedSql generateSql(@PathVariable Long connectionId, @Valid @RequestBody QuerySpec spec) {
        return new GeneratedSql(queryBuilderService.generateSql(connectionId, spec));
    }

    @PostMapping("/api/connections/{connectionId}/query-builder/execute")
    public SqlExecutionResult execute(@PathVariable Long connectionId, @Valid @RequestBody QuerySpec spec) {
        String sql = queryBuilderService.generateSql(connectionId, spec);
        return sqlExecutionService.execute(connectionId, sql);
    }

    @GetMapping("/api/connections/{connectionId}/saved-queries")
    public List<SavedQueryResponse> listSavedQueries(@PathVariable Long connectionId) {
        return savedQueryService.list(connectionId);
    }

    @PostMapping("/api/connections/{connectionId}/saved-queries")
    @ResponseStatus(HttpStatus.CREATED)
    public SavedQueryResponse saveQuery(@PathVariable Long connectionId, @Valid @RequestBody SaveQueryRequest req) {
        return savedQueryService.save(connectionId, req);
    }

    @DeleteMapping("/api/saved-queries/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteSavedQuery(@PathVariable Long id) {
        savedQueryService.delete(id);
    }
}
