package com.dbstudio.sql;

import com.dbstudio.sql.SqlModels.ExecuteSqlRequest;
import com.dbstudio.sql.SqlModels.SqlExecutionResult;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class SqlController {

    private final SqlExecutionService sqlExecutionService;

    public SqlController(SqlExecutionService sqlExecutionService) {
        this.sqlExecutionService = sqlExecutionService;
    }

    @PostMapping("/api/connections/{connectionId}/sql/execute")
    public SqlExecutionResult execute(@PathVariable Long connectionId, @Valid @RequestBody ExecuteSqlRequest req) {
        return sqlExecutionService.execute(connectionId, req.sql());
    }
}
