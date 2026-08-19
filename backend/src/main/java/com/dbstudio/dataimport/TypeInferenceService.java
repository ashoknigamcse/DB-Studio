package com.dbstudio.dataimport;

import org.springframework.stereotype.Service;

import java.util.List;
import java.util.regex.Pattern;

/** Infers a logical column type from a sample of string values (as seen in raw CSV/Excel cells). */
@Service
public class TypeInferenceService {

    private static final Pattern INTEGER = Pattern.compile("^-?\\d+$");
    private static final Pattern DECIMAL = Pattern.compile("^-?\\d+\\.\\d+$");
    private static final Pattern BOOLEAN = Pattern.compile("^(true|false)$", Pattern.CASE_INSENSITIVE);
    private static final Pattern DATE = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}$");
    private static final Pattern TIMESTAMP = Pattern.compile("^\\d{4}-\\d{2}-\\d{2}[T ]\\d{2}:\\d{2}:\\d{2}.*$");

    public String inferType(List<String> samples) {
        boolean sawValue = false;
        boolean allInt = true, allDecimal = true, allBoolean = true, allDate = true, allTimestamp = true;
        int maxLength = 0;

        for (String raw : samples) {
            if (raw == null || raw.isBlank()) {
                continue; // nulls don't rule out any type
            }
            sawValue = true;
            String v = raw.trim();
            maxLength = Math.max(maxLength, v.length());
            if (!INTEGER.matcher(v).matches()) allInt = false;
            if (!(DECIMAL.matcher(v).matches() || INTEGER.matcher(v).matches())) allDecimal = false;
            if (!BOOLEAN.matcher(v).matches()) allBoolean = false;
            if (!DATE.matcher(v).matches()) allDate = false;
            if (!TIMESTAMP.matcher(v).matches()) allTimestamp = false;
        }

        if (!sawValue) return "VARCHAR";
        if (allBoolean) return "BOOLEAN";
        if (allInt) return maxLength > 9 ? "BIGINT" : "INTEGER";
        if (allDecimal) return "DECIMAL";
        if (allDate) return "DATE";
        if (allTimestamp) return "TIMESTAMP";
        return maxLength > 255 ? "TEXT" : "VARCHAR";
    }
}
