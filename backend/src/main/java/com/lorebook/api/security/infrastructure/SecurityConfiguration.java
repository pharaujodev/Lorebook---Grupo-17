package com.lorebook.api.security.infrastructure;

import com.lorebook.api.accounts.application.OnlineAccounts;
import com.lorebook.api.accounts.domain.OnlineAccount.Role;
import com.lorebook.api.accounts.domain.OnlineAccount.Status;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

@Configuration(proxyBeanMethods = false)
class SecurityConfiguration {

    private static final String AUTHENTICATED = "authenticated";
    private static final String ACCOUNT_ACTIVE = "ACCOUNT_ACTIVE";
    private static final String ROLE_ADMIN = "ROLE_ADMIN";
    private static final Pattern UUID_FORMAT =
            Pattern.compile("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}", Pattern.CASE_INSENSITIVE);
    private static final OAuth2Error INVALID_ACCOUNT_TOKEN =
            new OAuth2Error("invalid_token", "Token de conta inválido.", null);

    @Bean
    SecurityFilterChain apiSecurity(HttpSecurity http, OnlineAccounts accounts) throws Exception {
        return http
                .cors(Customizer.withDefaults())
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .csrf(csrf -> csrf.disable())
                .authorizeHttpRequests(access -> access
                        .requestMatchers("/api/admin/**").hasAuthority(ROLE_ADMIN)
                        .requestMatchers("/api/me", "/api/credits", "/api/credits/**", "/api/projects", "/api/projects/**", "/api/sync/**").hasAuthority(ACCOUNT_ACTIVE)
                        .anyRequest().denyAll())
                .oauth2ResourceServer(server -> server.jwt(jwt -> jwt.jwtAuthenticationConverter(
                        token -> accountAuthentication(token, accounts))))
                .build();
    }

    @Bean
    UrlBasedCorsConfigurationSource corsConfigurationSource(
            @Value("${lorebook.web.allowed-origin}") String webOrigin) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(List.of(webOrigin));
        cors.setAllowedMethods(List.of(HttpMethod.GET.name(), HttpMethod.POST.name(),
                HttpMethod.PUT.name(), HttpMethod.DELETE.name()));
        cors.setAllowedHeaders(List.of(HttpHeaders.AUTHORIZATION, HttpHeaders.CONTENT_TYPE));
        var source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/projects", cors);
        source.registerCorsConfiguration("/api/projects/**", cors);
        source.registerCorsConfiguration("/api/me", cors);
        source.registerCorsConfiguration("/api/credits", cors);
        source.registerCorsConfiguration("/api/credits/**", cors);
        source.registerCorsConfiguration("/api/sync/**", cors);
        source.registerCorsConfiguration("/api/admin/**", cors);
        return source;
    }

    @Bean
    JwtDecoder supabaseJwtDecoder(
            @Value("${lorebook.auth.issuer}") String issuer,
            @Value("${lorebook.auth.jwk-set-uri}") String jwkSetUri) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwkSetUri)
                .jwsAlgorithms(algorithms -> algorithms.addAll(List.of(SignatureAlgorithm.ES256, SignatureAlgorithm.RS256)))
                .build();
        decoder.setJwtValidator(new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer),
                SecurityConfiguration::validateAccountClaims));
        return decoder;
    }

    private static JwtAuthenticationToken accountAuthentication(Jwt token, OnlineAccounts accounts) {
        var account = accounts.resolve(UUID.fromString(token.getSubject()), token.getClaimAsString("email"));
        if (account.status() == Status.DISABLED) return new JwtAuthenticationToken(token, List.of());
        var active = new SimpleGrantedAuthority(ACCOUNT_ACTIVE);
        return new JwtAuthenticationToken(token, account.role() == Role.ADMIN
                ? List.of(active, new SimpleGrantedAuthority(ROLE_ADMIN)) : List.of(active));
    }

    private static OAuth2TokenValidatorResult validateAccountClaims(Jwt token) {
        String subject = token.getSubject();
        List<String> audiences = token.getAudience();
        boolean valid = subject != null
                && UUID_FORMAT.matcher(subject).matches()
                && token.getExpiresAt() != null
                && audiences != null
                && audiences.contains(AUTHENTICATED)
                && AUTHENTICATED.equals(token.getClaimAsString("role"));
        return valid
                ? OAuth2TokenValidatorResult.success()
                : OAuth2TokenValidatorResult.failure(INVALID_ACCOUNT_TOKEN);
    }
}
