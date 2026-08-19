package com.dbstudio.dialect;

import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.stereotype.Component;

@Component
public class DialectFactory {

    private final Map<DbEngine, DbDialect> dialects;

    public DialectFactory(List<DbDialect> allDialects) {
        this.dialects = allDialects.stream().collect(Collectors.toMap(DbDialect::engine, d -> d));
    }

    public DbDialect get(DbEngine engine) {
        DbDialect dialect = dialects.get(engine);
        if (dialect == null) {
            throw new IllegalArgumentException("No dialect registered for engine: " + engine);
        }
        return dialect;
    }
}
