package com.dbstudio.dataimport;

import org.apache.poi.openxml4j.opc.OPCPackage;
import org.apache.poi.util.XMLHelper;
import org.apache.poi.xssf.eventusermodel.XSSFReader;
import org.apache.poi.xssf.eventusermodel.XSSFSheetXMLHandler;
import org.apache.poi.xssf.eventusermodel.XSSFSheetXMLHandler.SheetContentsHandler;
import org.apache.poi.xssf.model.SharedStrings;
import org.apache.poi.xssf.usermodel.XSSFComment;
import org.xml.sax.ContentHandler;
import org.xml.sax.InputSource;
import org.xml.sax.XMLReader;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

/**
 * Streams the first sheet of an .xlsx file row by row using POI's SAX event API
 * (XSSFReader + XSSFSheetXMLHandler) - avoids loading the whole workbook into memory,
 * which matters for the 100k+ row imports this app targets.
 */
public class ExcelRowSource implements RowSource {

    private final InputStream inputStream;

    public ExcelRowSource(InputStream inputStream) {
        this.inputStream = inputStream;
    }

    private static class StopParsing extends RuntimeException {
    }

    @Override
    public void forEachRow(RowConsumer consumer) throws IOException {
        try (OPCPackage pkg = OPCPackage.open(inputStream)) {
            XSSFReader reader = new XSSFReader(pkg);
            SharedStrings sharedStrings = reader.getSharedStringsTable();
            XMLReader xmlReader = XMLHelper.newXMLReader();

            SheetContentsHandler handler = new SheetContentsHandler() {
                private List<String> currentRow = new ArrayList<>();

                @Override
                public void startRow(int rowNum) {
                    currentRow = new ArrayList<>();
                }

                @Override
                public void endRow(int rowNum) {
                    try {
                        if (!consumer.accept(currentRow)) {
                            throw new StopParsing();
                        }
                    } catch (IOException e) {
                        throw new RuntimeException(e);
                    }
                }

                @Override
                public void cell(String cellReference, String formattedValue, XSSFComment comment) {
                    currentRow.add(formattedValue);
                }

                @Override
                public void headerFooter(String text, boolean isHeader, String tagName) {
                    // not relevant to data import
                }
            };

            ContentHandler contentHandler = new XSSFSheetXMLHandler(reader.getStylesTable(), sharedStrings, handler, false);
            xmlReader.setContentHandler(contentHandler);

            Iterator<InputStream> sheets = reader.getSheetsData();
            if (sheets.hasNext()) {
                try (InputStream sheetStream = sheets.next()) {
                    xmlReader.parse(new InputSource(sheetStream));
                } catch (StopParsing stop) {
                    // early termination requested by the consumer (e.g. preview sampling) - not an error
                }
            }
        } catch (StopParsing stop) {
            // thrown from within SAX callbacks, propagates past the try-with-resources above too
        } catch (Exception e) {
            if (e.getCause() instanceof IOException io) {
                throw io;
            }
            throw new IOException("Failed to read Excel file: " + e.getMessage(), e);
        }
    }
}
