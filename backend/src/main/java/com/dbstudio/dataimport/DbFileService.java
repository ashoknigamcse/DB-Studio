package com.dbstudio.dataimport;

import com.dbstudio.dataimport.ImportModels.ImportFormat;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.List;

/** Opens uploaded SQLite / MS Access file-databases via JDBC and lists their tables for the import wizard. */
@Service
public class DbFileService {

    public Path stage(MultipartFile file) {
        try {
            Path tempFile = Files.createTempFile("dbstudio-dbfile-", "-" + safeName(file.getOriginalFilename()));
            file.transferTo(tempFile);
            return tempFile;
        } catch (IOException e) {
            throw new IllegalStateException("Failed to stage uploaded file: " + e.getMessage(), e);
        }
    }

    public List<String> listTables(Path filePath, ImportFormat format) {
        try (Connection conn = open(filePath, format)) {
            List<String> tables = new ArrayList<>();
            DatabaseMetaData meta = conn.getMetaData();
            try (ResultSet rs = meta.getTables(null, null, "%", new String[]{"TABLE"})) {
                while (rs.next()) {
                    String name = rs.getString("TABLE_NAME");
                    if (name != null && !name.startsWith("sqlite_")) {
                        tables.add(name);
                    }
                }
            }
            return tables;
        } catch (SQLException e) {
            throw new IllegalStateException("Failed to read database file: " + e.getMessage(), e);
        }
    }

    public Connection open(Path filePath, ImportFormat format) throws SQLException {
        return switch (format) {
            case SQLITE -> DriverManager.getConnection("jdbc:sqlite:" + filePath.toAbsolutePath());
            case ACCESS -> DriverManager.getConnection("jdbc:ucanaccess://" + filePath.toAbsolutePath());
            default -> throw new IllegalArgumentException(format + " is not a file-database format");
        };
    }

    private String safeName(String name) {
        if (name == null) return "upload";
        return name.replaceAll("[^a-zA-Z0-9._-]", "_");
    }
}
