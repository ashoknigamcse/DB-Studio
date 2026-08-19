package com.dbstudio.dataimport;

import com.linuxense.javadbf.DBFField;
import com.linuxense.javadbf.DBFReader;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;

/** Streams a dBase (.dbf) file record by record via javadbf - no full-file buffering. */
public class DbfRowSource implements RowSource {

    private final InputStream inputStream;

    public DbfRowSource(InputStream inputStream) {
        this.inputStream = inputStream;
    }

    @Override
    public void forEachRow(RowConsumer consumer) throws IOException {
        DBFReader reader = new DBFReader(inputStream);
        try {
            int fieldCount = reader.getFieldCount();
            List<String> header = new ArrayList<>(fieldCount);
            for (int i = 0; i < fieldCount; i++) {
                DBFField field = reader.getField(i);
                header.add(field.getName());
            }
            if (!consumer.accept(header)) {
                return;
            }

            Object[] record;
            while ((record = reader.nextRecord()) != null) {
                List<String> row = new ArrayList<>(record.length);
                for (Object value : record) {
                    row.add(value == null ? null : value.toString());
                }
                if (!consumer.accept(row)) {
                    break;
                }
            }
        } finally {
            inputStream.close(); // javadbf 0.4.0's DBFReader has no close() of its own
        }
    }
}
