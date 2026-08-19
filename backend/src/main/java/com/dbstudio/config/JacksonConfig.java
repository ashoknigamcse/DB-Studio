package com.dbstudio.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class JacksonConfig {

    /** A bare `new ObjectMapper()` has no support for java.time types (Instant, etc.) at all - every entity
     * in this app has Instant createdAt/updatedAt fields, so registering JavaTimeModule isn't optional. Also
     * disables WRITE_DATES_AS_TIMESTAMPS so those fields serialize as ISO-8601 strings (what the frontend
     * already expects everywhere, e.g. `new Date(dashboard.createdAt)`) instead of numeric epoch arrays. */
    @Bean
    public ObjectMapper objectMapper() {
        ObjectMapper mapper = new ObjectMapper();
        mapper.registerModule(new JavaTimeModule());
        mapper.disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        return mapper;
    }
}
