package com.dbstudio.connection;

import org.springframework.stereotype.Component;
import org.springframework.web.context.annotation.SessionScope;

/** Tracks which saved connection is "active" for the current browser session. */
@Component
@SessionScope
public class ActiveConnectionContext {

    private Long activeConnectionId;

    public Long getActiveConnectionId() {
        return activeConnectionId;
    }

    public void setActiveConnectionId(Long id) {
        this.activeConnectionId = id;
    }
}
