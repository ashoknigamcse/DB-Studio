package com.dbstudio.querybuilder;

import com.dbstudio.connection.ConnectionService;
import com.dbstudio.dialect.DbDialect;
import com.dbstudio.dialect.DbEngine;
import com.dbstudio.dialect.DialectFactory;
import com.dbstudio.entity.SavedConnection;
import com.dbstudio.entity.SavedQuery;
import com.dbstudio.repository.SavedQueryRepository;
import jakarta.persistence.EntityNotFoundException;
import com.dbstudio.querybuilder.QueryBuilderModels.Aggregate;
import com.dbstudio.querybuilder.QueryBuilderModels.ColumnRef;
import com.dbstudio.querybuilder.QueryBuilderModels.FilterSpec;
import com.dbstudio.querybuilder.QueryBuilderModels.HavingSpec;
import com.dbstudio.querybuilder.QueryBuilderModels.JoinSpec;
import com.dbstudio.querybuilder.QueryBuilderModels.OrderSpec;
import com.dbstudio.querybuilder.QueryBuilderModels.QuerySpec;
import com.dbstudio.querybuilder.QueryBuilderModels.SelectedColumn;
import com.dbstudio.querybuilder.QueryBuilderModels.TableRef;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/** Turns a structured visual-query spec into dialect-correct SQL - no string SQL from the frontend. */
@Service
public class QueryBuilderService {

    private static final Set<String> SIMPLE_OPERATORS = Set.of(
            "=", "!=", ">", "<", ">=", "<=", "LIKE", "NOT LIKE", "IS NULL", "IS NOT NULL", "= (IGNORE CASE)");
    private static final Set<String> LIST_OPERATORS = Set.of("IN", "NOT IN");
    private static final Set<String> RANGE_OPERATORS = Set.of("BETWEEN", "NOT BETWEEN");

    private final ConnectionService connectionService;
    private final DialectFactory dialectFactory;
    private final SavedQueryRepository savedQueryRepository;

    // Depends on the repository directly (not SavedQueryService) to avoid a circular dependency -
    // SavedQueryService itself calls into this service to generate SQL when saving a query.
    public QueryBuilderService(ConnectionService connectionService, DialectFactory dialectFactory, SavedQueryRepository savedQueryRepository) {
        this.connectionService = connectionService;
        this.dialectFactory = dialectFactory;
        this.savedQueryRepository = savedQueryRepository;
    }

    public String generateSql(Long connectionId, QuerySpec spec) {
        DbDialect dialect = dialectFor(connectionId);
        StringBuilder sql = new StringBuilder("SELECT ");
        if (spec.distinct()) {
            sql.append("DISTINCT ");
        }

        sql.append(spec.columns().stream().map(c -> renderColumn(dialect, c)).collect(Collectors.joining(", ")));
        sql.append("\nFROM ").append(renderFromSource(dialect, spec)).append(" AS ").append(dialect.quoteIdentifier(spec.baseTable().alias()));

        if (spec.joins() != null) {
            for (JoinSpec join : spec.joins()) {
                sql.append("\n").append(joinKeyword(join.type())).append(" ").append(qualify(dialect, join.table()))
                        .append(" AS ").append(dialect.quoteIdentifier(join.table().alias()));
                if (join.type() != QueryBuilderModels.JoinType.CROSS) {
                    if (join.onLeft() == null || join.onRight() == null
                            || join.onLeft().column() == null || join.onLeft().column().isBlank()
                            || join.onRight().column() == null || join.onRight().column().isBlank()) {
                        throw new IllegalArgumentException("Join on " + join.table().alias() + " requires both onLeft and onRight columns to be selected (only CROSS JOIN can omit them)");
                    }
                    sql.append(" ON ").append(renderColumnRef(dialect, join.onLeft()))
                            .append(" = ").append(renderColumnRef(dialect, join.onRight()));
                }
            }
        }

        if (spec.filters() != null && !spec.filters().isEmpty()) {
            sql.append("\nWHERE ");
            sql.append(spec.filters().stream().map(f -> renderFilter(dialect, f)).collect(Collectors.joining(" AND ")));
        }

        if (spec.groupBy() != null && !spec.groupBy().isEmpty()) {
            sql.append("\nGROUP BY ");
            sql.append(spec.groupBy().stream().map(c -> renderColumnRef(dialect, c)).collect(Collectors.joining(", ")));
        }

        if (spec.having() != null && !spec.having().isEmpty()) {
            sql.append("\nHAVING ");
            sql.append(spec.having().stream().map(h -> renderHaving(dialect, spec.columns(), h)).collect(Collectors.joining(" AND ")));
        }

        if (spec.orderBy() != null && !spec.orderBy().isEmpty()) {
            sql.append("\nORDER BY ");
            sql.append(spec.orderBy().stream().map(o -> renderColumnRef(dialect, new ColumnRef(o.tableAlias(), o.column()))
                    + " " + ("DESC".equalsIgnoreCase(o.direction()) ? "DESC" : "ASC")).collect(Collectors.joining(", ")));
        }

        appendLimitOffset(dialect, spec, sql);

        return sql.toString();
    }

    /** LIMIT/OFFSET syntax genuinely differs per engine; MSSQL's OFFSET/FETCH additionally requires an ORDER BY. */
    private void appendLimitOffset(DbDialect dialect, QuerySpec spec, StringBuilder sql) {
        boolean hasLimit = spec.limit() != null && spec.limit() > 0;
        boolean hasOffset = spec.offset() != null && spec.offset() > 0;
        if (!hasLimit && !hasOffset) {
            return;
        }
        if (dialect.engine() == DbEngine.MSSQL) {
            if (spec.orderBy() == null || spec.orderBy().isEmpty()) {
                throw new IllegalArgumentException("LIMIT/OFFSET on MSSQL requires an ORDER BY column");
            }
            sql.append("\nOFFSET ").append(hasOffset ? spec.offset() : 0).append(" ROWS");
            if (hasLimit) {
                sql.append(" FETCH NEXT ").append(spec.limit()).append(" ROWS ONLY");
            }
        } else {
            if (hasLimit) {
                sql.append("\nLIMIT ").append(spec.limit());
            }
            if (hasOffset) {
                sql.append("\nOFFSET ").append(spec.offset());
            }
        }
    }

    private String renderColumn(DbDialect dialect, SelectedColumn c) {
        boolean isStar = "*".equals(c.column());
        if (isStar && c.aggregate() != Aggregate.COUNT) {
            throw new IllegalArgumentException("'*' is only valid with COUNT - it counts rows, not a specific column's values");
        }
        if (c.condition() != null && (c.aggregate() == null || c.aggregate() == Aggregate.NONE)) {
            throw new IllegalArgumentException("A per-column condition requires an aggregate - it scopes what the aggregate counts/sums, not a plain column value");
        }
        String ref = isStar ? "*" : renderColumnRef(dialect, new ColumnRef(c.tableAlias(), c.column()));
        String expr;
        if (c.aggregate() == null || c.aggregate() == Aggregate.NONE) {
            expr = ref;
        } else if (c.condition() != null) {
            String conditionSql = renderConditionSpec(dialect, c.condition());
            String thenValue = c.aggregate() == Aggregate.COUNT ? "1" : ref;
            expr = c.aggregate() + "(CASE WHEN " + conditionSql + " THEN " + thenValue + " END)";
        } else {
            expr = c.aggregate() + "(" + ref + ")";
        }
        String alias = c.alias() != null && !c.alias().isBlank() ? c.alias()
                : (c.aggregate() != null && c.aggregate() != Aggregate.NONE ? c.aggregate() + "_" + (isStar ? "all" : c.column()) : c.column());
        return expr + " AS " + dialect.quoteIdentifier(alias);
    }

    private String renderConditionSpec(DbDialect dialect, QueryBuilderModels.ConditionSpec cond) {
        String ref = renderColumnRef(dialect, new ColumnRef(cond.tableAlias(), cond.column()));
        if ("= (IGNORE CASE)".equalsIgnoreCase(cond.operator())) {
            return "LOWER(" + ref + ") = LOWER(" + renderLiteral(cond.value()) + ")";
        }
        return renderCondition(ref, cond.operator(), cond.value(), cond.values());
    }

    /** Renders the same expression as the matching SELECT column (not its alias) - referencing a SELECT alias in HAVING isn't reliably portable. */
    private String renderHaving(DbDialect dialect, List<SelectedColumn> columns, HavingSpec h) {
        SelectedColumn matched = columns.stream()
                .filter(c -> h.columnAlias().equals(c.alias() != null && !c.alias().isBlank() ? c.alias() : c.column()))
                .findFirst()
                .orElseThrow(() -> new IllegalArgumentException("HAVING references unknown output column: " + h.columnAlias()));

        String ref = renderColumnRef(dialect, new ColumnRef(matched.tableAlias(), matched.column()));
        String expr = (matched.aggregate() == null || matched.aggregate() == Aggregate.NONE) ? ref : matched.aggregate() + "(" + ref + ")";
        return renderCondition(expr, h.operator(), h.value(), h.values());
    }

    private String renderFilter(DbDialect dialect, FilterSpec f) {
        String ref = renderColumnRef(dialect, new ColumnRef(f.tableAlias(), f.column()));
        String op = f.operator().toUpperCase();
        if (op.equals("= (IGNORE CASE)")) {
            return "LOWER(" + ref + ") = LOWER(" + renderLiteral(f.value()) + ")";
        }
        return renderCondition(ref, f.operator(), f.value(), f.values());
    }

    private String renderCondition(String ref, String operator, Object value, List<Object> values) {
        String op = operator.toUpperCase();
        if (op.contains("NULL")) {
            return ref + " " + op;
        }
        if (LIST_OPERATORS.contains(op)) {
            if (values == null || values.isEmpty()) {
                throw new IllegalArgumentException(op + " requires at least one value");
            }
            String list = values.stream().map(this::renderLiteral).collect(Collectors.joining(", "));
            return ref + " " + op + " (" + list + ")";
        }
        if (RANGE_OPERATORS.contains(op)) {
            if (values == null || values.size() != 2) {
                throw new IllegalArgumentException(op + " requires exactly two values (from, to)");
            }
            return ref + " " + op + " " + renderLiteral(values.get(0)) + " AND " + renderLiteral(values.get(1));
        }
        if (!SIMPLE_OPERATORS.contains(op)) {
            throw new IllegalArgumentException("Unsupported operator: " + operator);
        }
        if (op.equals("= (IGNORE CASE)")) {
            // handled by caller (needs the raw ref, not this pre-wrapped one) - defensive fallback only
            return "LOWER(" + ref + ") = LOWER(" + renderLiteral(value) + ")";
        }
        return ref + " " + op + " " + renderLiteral(value);
    }

    private String renderLiteral(Object value) {
        if (value == null) return "NULL";
        if (value instanceof Number || value instanceof Boolean) return value.toString();
        return "'" + value.toString().replace("'", "''") + "'";
    }

    private String renderColumnRef(DbDialect dialect, ColumnRef ref) {
        return dialect.quoteIdentifier(ref.tableAlias()) + "." + dialect.quoteIdentifier(ref.column());
    }

    /** The FROM source is either a real table, or - for chained/nested queries - another saved query's
     * result wrapped as a subquery, the same technique dashboard widgets already use to filter saved queries. */
    private String renderFromSource(DbDialect dialect, QuerySpec spec) {
        if (spec.baseSavedQueryId() == null) {
            return qualify(dialect, spec.baseTable());
        }
        SavedQuery inner = savedQueryRepository.findById(spec.baseSavedQueryId())
                .orElseThrow(() -> new EntityNotFoundException("Saved query not found: " + spec.baseSavedQueryId()));
        return "(" + inner.getGeneratedSql() + ")";
    }

    private String qualify(DbDialect dialect, TableRef table) {
        if (table.schema() == null || table.schema().isBlank()) {
            return dialect.quoteIdentifier(table.name());
        }
        return dialect.quoteIdentifier(table.schema()) + "." + dialect.quoteIdentifier(table.name());
    }

    private String joinKeyword(QueryBuilderModels.JoinType type) {
        return switch (type) {
            case INNER -> "INNER JOIN";
            case LEFT -> "LEFT JOIN";
            case RIGHT -> "RIGHT JOIN";
            case FULL -> "FULL JOIN";
            case CROSS -> "CROSS JOIN";
        };
    }

    private DbDialect dialectFor(Long connectionId) {
        SavedConnection entity = connectionService.findEntity(connectionId);
        return dialectFactory.get(entity.getEngine());
    }
}
