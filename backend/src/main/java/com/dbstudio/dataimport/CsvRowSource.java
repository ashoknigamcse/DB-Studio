package com.dbstudio.dataimport;

import org.apache.commons.csv.CSVFormat;
import org.apache.commons.csv.CSVParser;
import org.apache.commons.csv.CSVRecord;

import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/** Streams a CSV file row by row via Commons CSV - constant memory regardless of file size. */
public class CsvRowSource implements RowSource {

    private final InputStream inputStream;
    private final char delimiter;

    public CsvRowSource(InputStream inputStream) {
        this(inputStream, ',');
    }

    public CsvRowSource(InputStream inputStream, char delimiter) {
        this.inputStream = inputStream;
        this.delimiter = delimiter;
    }

    @Override
    public void forEachRow(RowConsumer consumer) throws IOException {
        CSVFormat format = CSVFormat.DEFAULT.builder().setIgnoreEmptyLines(true).setDelimiter(delimiter).build();
        try (InputStreamReader reader = new InputStreamReader(inputStream, StandardCharsets.UTF_8);
             CSVParser parser = new CSVParser(reader, format)) {
            for (CSVRecord record : parser) {
                List<String> row = new ArrayList<>(record.size());
                for (String value : record) {
                    row.add(value);
                }
                if (!consumer.accept(row)) {
                    break;
                }
            }
        }
    }
}
