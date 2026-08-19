package com.dbstudio.dataimport;

import com.fasterxml.jackson.core.JsonFactory;
import com.fasterxml.jackson.core.JsonParser;
import com.fasterxml.jackson.core.JsonToken;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Streams JSON records - either a top-level array of objects or JSON Lines (one object per value,
 * which Jackson's streaming parser reads as consecutive root-level tokens without extra config).
 * The first record's keys become a synthetic header row, so downstream code can treat this exactly
 * like a CSV file with a header. If a recordPath is given (dotted field path to a nested array),
 * the whole document is parsed into memory to navigate to it - a deliberate tradeoff since
 * path-based imports are typically small curated exports, not the 100k-row streaming case.
 */
public class JsonRowSource implements RowSource {

    private final InputStream inputStream;
    private final String recordPath;
    private static final ObjectMapper MAPPER = new ObjectMapper();

    public JsonRowSource(InputStream inputStream, String recordPath) {
        this.inputStream = inputStream;
        this.recordPath = recordPath;
    }

    @Override
    public void forEachRow(RowConsumer consumer) throws IOException {
        if (recordPath != null && !recordPath.isBlank()) {
            forEachRowViaTree(consumer);
        } else {
            forEachRowStreaming(consumer);
        }
    }

    private void forEachRowViaTree(RowConsumer consumer) throws IOException {
        JsonNode root = MAPPER.readTree(inputStream);
        JsonNode node = root;
        for (String segment : recordPath.split("\\.")) {
            if (node == null) break;
            node = node.get(segment);
        }
        if (node == null || !node.isArray()) {
            throw new IllegalArgumentException("JSON record path '" + recordPath + "' did not resolve to an array");
        }
        List<String> header = null;
        Iterator<JsonNode> it = node.elements();
        while (it.hasNext()) {
            JsonNode element = it.next();
            Map<String, String> record = flatten(element);
            if (header == null) {
                header = new ArrayList<>(record.keySet());
                if (!consumer.accept(header)) return;
            }
            if (!consumer.accept(toRow(header, record))) return;
        }
    }

    private void forEachRowStreaming(RowConsumer consumer) throws IOException {
        JsonFactory factory = MAPPER.getFactory();
        try (JsonParser parser = factory.createParser(inputStream)) {
            List<String> header = null;
            JsonToken token;
            while ((token = parser.nextToken()) != null) {
                if (token == JsonToken.START_OBJECT) {
                    JsonNode node = MAPPER.readTree(parser);
                    Map<String, String> record = flatten(node);
                    if (header == null) {
                        header = new ArrayList<>(record.keySet());
                        if (!consumer.accept(header)) return;
                    }
                    if (!consumer.accept(toRow(header, record))) return;
                }
                // START_ARRAY / END_ARRAY / etc. are just skipped over - we only care about objects
            }
        }
    }

    private Map<String, String> flatten(JsonNode node) {
        Map<String, String> result = new LinkedHashMap<>();
        node.fields().forEachRemaining(entry -> {
            JsonNode value = entry.getValue();
            if (value.isValueNode()) {
                result.put(entry.getKey(), value.isNull() ? null : value.asText());
            } else {
                result.put(entry.getKey(), value.toString()); // nested object/array -> raw JSON text
            }
        });
        return result;
    }

    private List<String> toRow(List<String> header, Map<String, String> record) {
        List<String> row = new ArrayList<>(header.size());
        for (String col : header) {
            row.add(record.get(col));
        }
        return row;
    }
}
