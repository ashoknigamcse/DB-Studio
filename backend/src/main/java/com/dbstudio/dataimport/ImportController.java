package com.dbstudio.dataimport;

import com.dbstudio.dataimport.ImportModels.ImportFormat;
import com.dbstudio.dataimport.ImportModels.ImportJobStatusResponse;
import com.dbstudio.dataimport.ImportModels.ImportOptions;
import com.dbstudio.dataimport.ImportModels.ImportPreview;
import com.dbstudio.dataimport.ImportModels.StartImportRequest;
import jakarta.validation.Valid;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

@RestController
public class ImportController {

    private final ImportPreviewService previewService;
    private final ImportJobService jobService;
    private final DbFileService dbFileService;

    public ImportController(ImportPreviewService previewService, ImportJobService jobService, DbFileService dbFileService) {
        this.previewService = previewService;
        this.jobService = jobService;
        this.dbFileService = dbFileService;
    }

    /** Lists the tables inside an uploaded SQLite/Access file so the user can pick one to import. */
    @PostMapping("/api/import/db-file/tables")
    public List<String> listDbFileTables(@RequestPart("file") MultipartFile file,
                                          @RequestParam ImportFormat format) throws IOException {
        Path staged = dbFileService.stage(file);
        try {
            return dbFileService.listTables(staged, format);
        } finally {
            Files.deleteIfExists(staged);
        }
    }

    @PostMapping("/api/connections/{connectionId}/import/preview")
    public ImportPreview preview(@PathVariable Long connectionId,
                                  @RequestPart("file") MultipartFile file,
                                  @RequestParam(defaultValue = "true") boolean hasHeaderRow,
                                  @RequestPart(value = "options", required = false) ImportOptions options) {
        return previewService.preview(file, hasHeaderRow, options);
    }

    @PostMapping("/api/connections/{connectionId}/import/start")
    public Map<String, String> start(@PathVariable Long connectionId,
                                      @RequestPart("file") MultipartFile file,
                                      @Valid @RequestPart("request") StartImportRequest req) {
        String jobId = jobService.startImport(connectionId, file, req);
        return Map.of("jobId", jobId);
    }

    @GetMapping("/api/import/jobs/{jobId}")
    public ImportJobStatusResponse status(@PathVariable String jobId) {
        return jobService.getStatus(jobId);
    }
}
