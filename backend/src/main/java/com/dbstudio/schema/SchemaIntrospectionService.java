package com.dbstudio.schema;

import com.dbstudio.connection.ConnectionService;
import com.dbstudio.schema.SchemaModels.ColumnInfo;
import com.dbstudio.schema.SchemaModels.ForeignKeyInfo;
import com.dbstudio.schema.SchemaModels.IndexInfo;
import com.dbstudio.schema.SchemaModels.TableDetail;
import com.dbstudio.schema.SchemaModels.TableSummary;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Uniform introspection across Postgres/MySQL/MSSQL via JDBC DatabaseMetaData -
 * the one part of the JDBC spec that is genuinely portable across engines.
 */
@Service
public class SchemaIntrospectionService {

    private final ConnectionService connectionService;

    public SchemaIntrospectionService(ConnectionService connectionService) {
        this.connectionService = connectionService;
    }

    public List<String> listSchemas(Long connectionId) {
        try (Connection conn = connectionService.openConnection(connectionId)) {
            List<String> schemas = new ArrayList<>();
            DatabaseMetaData meta = conn.getMetaData();
            try (ResultSet rs = meta.getSchemas()) {
                while (rs.next()) {
                    schemas.add(rs.getString("TABLE_SCHEM"));
                }
            }
            if (schemas.isEmpty()) {
                // MySQL treats the database itself as the schema/catalog.
                try (ResultSet rs = meta.getCatalogs()) {
                    while (rs.next()) {
                        schemas.add(rs.getString("TABLE_CAT"));
                    }
                }
            }
            return schemas;
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to list schemas: " + e.getMessage(), e);
        }
    }

    public List<TableSummary> listTables(Long connectionId, String schema) {
        try (Connection conn = connectionService.openConnection(connectionId)) {
            List<TableSummary> tables = new ArrayList<>();
            DatabaseMetaData meta = conn.getMetaData();
            String catalog = conn.getCatalog();
            try (ResultSet rs = meta.getTables(catalog, schema, "%", new String[]{"TABLE", "VIEW"})) {
                while (rs.next()) {
                    tables.add(new TableSummary(
                            rs.getString("TABLE_SCHEM"),
                            rs.getString("TABLE_NAME"),
                            rs.getString("TABLE_TYPE")));
                }
            }
            return tables;
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to list tables: " + e.getMessage(), e);
        }
    }

    public TableDetail describeTable(Long connectionId, String schema, String table) {
        try (Connection conn = connectionService.openConnection(connectionId)) {
            DatabaseMetaData meta = conn.getMetaData();
            String catalog = conn.getCatalog();

            Set<String> primaryKeys = new HashSet<>();
            try (ResultSet rs = meta.getPrimaryKeys(catalog, schema, table)) {
                while (rs.next()) {
                    primaryKeys.add(rs.getString("COLUMN_NAME"));
                }
            }

            List<ColumnInfo> columns = new ArrayList<>();
            try (ResultSet rs = meta.getColumns(catalog, schema, table, "%")) {
                while (rs.next()) {
                    String name = rs.getString("COLUMN_NAME");
                    columns.add(new ColumnInfo(
                            name,
                            rs.getString("TYPE_NAME"),
                            rs.getInt("COLUMN_SIZE"),
                            "YES".equalsIgnoreCase(rs.getString("IS_NULLABLE")),
                            rs.getString("COLUMN_DEF"),
                            primaryKeys.contains(name)));
                }
            }

            Map<String, IndexAccum> indexAccum = new LinkedHashMap<>();
            try (ResultSet rs = meta.getIndexInfo(catalog, schema, table, false, true)) {
                while (rs.next()) {
                    String indexName = rs.getString("INDEX_NAME");
                    if (indexName == null) continue;
                    String column = rs.getString("COLUMN_NAME");
                    boolean nonUnique = rs.getBoolean("NON_UNIQUE");
                    IndexAccum acc = indexAccum.computeIfAbsent(indexName, k -> new IndexAccum(!nonUnique));
                    if (column != null) {
                        acc.columns.add(column);
                    }
                }
            }
            List<IndexInfo> indexes = new ArrayList<>();
            indexAccum.forEach((name, acc) -> indexes.add(new IndexInfo(name, acc.columns, acc.unique)));

            List<ForeignKeyInfo> foreignKeys = new ArrayList<>();
            try (ResultSet rs = meta.getImportedKeys(catalog, schema, table)) {
                while (rs.next()) {
                    foreignKeys.add(new ForeignKeyInfo(
                            rs.getString("FK_NAME"),
                            rs.getString("FKCOLUMN_NAME"),
                            rs.getString("PKTABLE_SCHEM"),
                            rs.getString("PKTABLE_NAME"),
                            rs.getString("PKCOLUMN_NAME")));
                }
            }

            return new TableDetail(schema, table, columns, indexes, foreignKeys);
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to describe table: " + e.getMessage(), e);
        }
    }

    private static class IndexAccum {
        final boolean unique;
        final List<String> columns = new ArrayList<>();

        IndexAccum(boolean unique) {
            this.unique = unique;
        }
    }
}
