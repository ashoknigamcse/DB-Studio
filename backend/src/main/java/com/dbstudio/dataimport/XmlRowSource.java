package com.dbstudio.dataimport;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Streams XML records via StAX (JDK built-in, no extra dependency) - reads one record element at a
 * time rather than building a DOM, so file size doesn't matter. Each occurrence of recordElement
 * becomes one record; its direct child elements' text content become fields, keyed by tag name.
 */
public class XmlRowSource implements RowSource {

    private final InputStream inputStream;
    private final String recordElement;

    public XmlRowSource(InputStream inputStream, String recordElement) {
        this.inputStream = inputStream;
        this.recordElement = recordElement;
    }

    @Override
    public void forEachRow(RowConsumer consumer) throws IOException {
        XMLInputFactory factory = XMLInputFactory.newInstance();
        factory.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        factory.setProperty("javax.xml.stream.isSupportingExternalEntities", false);
        try {
            XMLStreamReader reader = factory.createXMLStreamReader(inputStream);
            List<String> header = null;
            while (reader.hasNext()) {
                int event = reader.next();
                if (event == XMLStreamConstants.START_ELEMENT && reader.getLocalName().equals(recordElement)) {
                    Map<String, String> record = readRecord(reader);
                    if (header == null) {
                        header = new ArrayList<>(record.keySet());
                        if (!consumer.accept(header)) return;
                    }
                    List<String> row = new ArrayList<>(header.size());
                    for (String col : header) {
                        row.add(record.get(col));
                    }
                    if (!consumer.accept(row)) return;
                }
            }
            reader.close();
        } catch (XMLStreamException e) {
            throw new IOException("Failed to read XML: " + e.getMessage(), e);
        }
    }

    /** Called with the reader positioned at the record element's START_ELEMENT; consumes through its END_ELEMENT. */
    private Map<String, String> readRecord(XMLStreamReader reader) throws XMLStreamException {
        Map<String, String> fields = new LinkedHashMap<>();
        int depth = 1;
        String currentField = null;
        StringBuilder text = new StringBuilder();
        while (depth > 0 && reader.hasNext()) {
            int event = reader.next();
            switch (event) {
                case XMLStreamConstants.START_ELEMENT -> {
                    depth++;
                    if (depth == 2) {
                        currentField = reader.getLocalName();
                        text.setLength(0);
                    }
                }
                case XMLStreamConstants.CHARACTERS, XMLStreamConstants.CDATA -> {
                    if (currentField != null) {
                        text.append(reader.getText());
                    }
                }
                case XMLStreamConstants.END_ELEMENT -> {
                    if (depth == 2 && currentField != null) {
                        fields.put(currentField, text.toString().trim());
                        currentField = null;
                    }
                    depth--;
                }
                default -> {
                }
            }
        }
        return fields;
    }
}
