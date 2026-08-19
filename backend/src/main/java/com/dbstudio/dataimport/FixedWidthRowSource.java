package com.dbstudio.dataimport;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Streams a fixed-width text file, splitting each line by user-supplied column lengths. */
public class FixedWidthRowSource implements RowSource {

    private final InputStream inputStream;
    private final List<Integer> columnLengths;

    public FixedWidthRowSource(InputStream inputStream, List<Integer> columnLengths) {
        this.inputStream = inputStream;
        this.columnLengths = columnLengths;
    }

    @Override
    public void forEachRow(RowConsumer consumer) throws IOException {
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(inputStream, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (line.isBlank()) continue;
                List<String> row = new ArrayList<>(columnLengths.size());
                int pos = 0;
                for (int len : columnLengths) {
                    int end = Math.min(pos + len, line.length());
                    row.add(pos < line.length() ? line.substring(pos, end).trim() : "");
                    pos += len;
                }
                if (!consumer.accept(row)) {
                    break;
                }
            }
        }
    }
}
