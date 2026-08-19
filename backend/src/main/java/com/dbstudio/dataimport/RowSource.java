package com.dbstudio.dataimport;

import java.io.IOException;
import java.util.List;

/** A streaming source of tabular rows (CSV or Excel), read one row at a time - never loads the whole file into memory. */
public interface RowSource {

    interface RowConsumer {
        /** Return false to stop iteration early (e.g. once a preview sample is big enough). */
        boolean accept(List<String> row) throws IOException;
    }

    void forEachRow(RowConsumer consumer) throws IOException;
}
