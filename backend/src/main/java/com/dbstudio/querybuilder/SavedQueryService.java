package com.dbstudio.querybuilder;

import com.dbstudio.entity.SavedQuery;
import com.dbstudio.querybuilder.QueryBuilderModels.QuerySpec;
import com.dbstudio.querybuilder.QueryBuilderModels.SaveQueryRequest;
import com.dbstudio.querybuilder.QueryBuilderModels.SavedQueryResponse;
import com.dbstudio.repository.SavedQueryRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

@Service
public class SavedQueryService {

    private final SavedQueryRepository repository;
    private final QueryBuilderService queryBuilderService;
    private final ObjectMapper objectMapper;

    public SavedQueryService(SavedQueryRepository repository, QueryBuilderService queryBuilderService, ObjectMapper objectMapper) {
        this.repository = repository;
        this.queryBuilderService = queryBuilderService;
        this.objectMapper = objectMapper;
    }

    public List<SavedQueryResponse> list(Long connectionId) {
        return repository.findByConnectionId(connectionId).stream().map(this::toResponse).collect(Collectors.toList());
    }

    public SavedQueryResponse save(Long connectionId, SaveQueryRequest req) {
        String sql = queryBuilderService.generateSql(connectionId, req.spec());
        SavedQuery entity = new SavedQuery();
        entity.setConnectionId(connectionId);
        entity.setName(req.name());
        entity.setSpecJson(writeSpec(req.spec()));
        entity.setGeneratedSql(sql);
        return toResponse(repository.save(entity));
    }

    public void delete(Long id) {
        if (!repository.existsById(id)) {
            throw new EntityNotFoundException("Saved query not found: " + id);
        }
        repository.deleteById(id);
    }

    private String writeSpec(QuerySpec spec) {
        try {
            return objectMapper.writeValueAsString(spec);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to serialize query spec: " + e.getMessage(), e);
        }
    }

    private QuerySpec readSpec(String json) {
        try {
            return objectMapper.readValue(json, QuerySpec.class);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to deserialize query spec: " + e.getMessage(), e);
        }
    }

    private SavedQueryResponse toResponse(SavedQuery e) {
        return new SavedQueryResponse(e.getId(), e.getName(), readSpec(e.getSpecJson()), e.getGeneratedSql(), e.getCreatedAt());
    }
}
