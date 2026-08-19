package com.dbstudio.security;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

/** Re-checks the currently logged-in user's own password, without touching their existing session - a
 * "type your password to confirm" gate in front of irreversible actions (dropping every table in a
 * database, wiping DB Studio's own settings), on top of whatever confirm dialog already exists in the UI.
 * Proves the request really came from the human at the keyboard, not a stray click, a browser
 * autofill/replay, or a script holding an authenticated session cookie. */
@Service
public class PasswordVerificationService {

    private final AuthenticationManager authenticationManager;

    public PasswordVerificationService(AuthenticationManager authenticationManager) {
        this.authenticationManager = authenticationManager;
    }

    /** Throws IllegalArgumentException (mapped to 400 by GlobalExceptionHandler) if the password doesn't
     * match the currently authenticated user, or if there's no authenticated user at all. */
    public void verifyCurrentUserPassword(String password) {
        Authentication current = SecurityContextHolder.getContext().getAuthentication();
        if (current == null || !current.isAuthenticated() || "anonymousUser".equals(current.getPrincipal())) {
            throw new IllegalArgumentException("Not signed in");
        }
        if (password == null || password.isBlank()) {
            throw new IllegalArgumentException("Password is required to confirm this action");
        }
        try {
            authenticationManager.authenticate(new UsernamePasswordAuthenticationToken(current.getName(), password));
        } catch (BadCredentialsException e) {
            throw new IllegalArgumentException("Incorrect password");
        }
    }
}
