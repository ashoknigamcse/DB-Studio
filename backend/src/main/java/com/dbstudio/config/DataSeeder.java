package com.dbstudio.config;

import com.dbstudio.entity.AppUser;
import com.dbstudio.repository.AppUserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final AppUserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final String defaultUsername;
    private final String defaultPassword;

    public DataSeeder(AppUserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       @Value("${app.security.default-username}") String defaultUsername,
                       @Value("${app.security.default-password}") String defaultPassword) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.defaultUsername = defaultUsername;
        this.defaultPassword = defaultPassword;
    }

    @Override
    public void run(String... args) {
        if (userRepository.findByUsername(defaultUsername).isEmpty()) {
            AppUser user = new AppUser();
            user.setUsername(defaultUsername);
            user.setPasswordHash(passwordEncoder.encode(defaultPassword));
            userRepository.save(user);
            log.info("Seeded default DB Studio user '{}'. Change the password after first login.", defaultUsername);
        }
    }
}
