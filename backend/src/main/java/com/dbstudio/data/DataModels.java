package com.dbstudio.data;

import java.util.List;
import java.util.Map;

public class DataModels {

    public record FilterCondition(String column, String operator, Object value) {
    }

    public record RowQueryRequest(
            int page,
            int pageSize,
            String sortColumn,
            String sortDirection, // "ASC" | "DESC"
            List<FilterCondition> filters
    ) {
    }

    public record RowPage(
            List<String> columns,
            List<Map<String, Object>> rows,
            long totalCount,
            int page,
            int pageSize
    ) {
    }

    public record InsertRowRequest(Map<String, Object> values) {
    }

    public record UpdateRowRequest(Map<String, Object> primaryKey, Map<String, Object> values) {
    }

    public record DeleteRowsRequest(List<Map<String, Object>> primaryKeys) {
    }

    public record DistinctValuesResponse(
            List<String> values,
            long totalDistinctCount,
            boolean truncated
    ) {
    }

    /** MIN/MAX of a widget's filter target column, as raw string renderings of whatever came back from the
     * DB - used to default a range/date-range filter control's bounds to the data's actual span instead of
     * leaving it blank. Either field is null if the column has no non-null values (or no rows at all). */
    public record ColumnRangeResponse(String min, String max) {
    }
}
