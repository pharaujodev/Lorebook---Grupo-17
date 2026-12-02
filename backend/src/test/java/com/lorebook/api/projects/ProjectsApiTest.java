package com.lorebook.api.projects;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.lorebook.api.ai.application.WorkChatProvider;
import com.lorebook.api.ai.application.PaymentConfirmationService;
import com.lorebook.api.ai.application.PaymentGateway.Confirmation;
import com.lorebook.api.ai.domain.AiIntegration.ModelOption;
import com.lorebook.api.ai.domain.WorkChat.Completion;
import com.lorebook.api.ai.domain.WorkChat.Message;
import com.nimbusds.jose.JOSEException;
import com.nimbusds.jose.JOSEObjectType;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.ECDSASigner;
import com.nimbusds.jose.jwk.Curve;
import com.nimbusds.jose.jwk.ECKey;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.gen.ECKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import com.jayway.jsonpath.JsonPath;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
@EnabledIfEnvironmentVariable(named = "LOREBOOK_TEST_DB_URL", matches = ".+")
@Transactional
class ProjectsApiTest {

    private static final String PATH = "/api/projects";
    private static final String EXPO_WEB_ORIGIN = "http://localhost:8081";
    private static final String ISSUER = "https://auth.lorebook.test/auth/v1";
    private static final ECKey SIGNING_KEY = newKey();
    private static HttpServer jwksServer;

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private JdbcClient jdbc;

    @Autowired
    private TestChatProvider chatProvider;

    @Autowired
    private PaymentConfirmationService payments;


    private MockMvc mvc;
    private UUID alice;
    private UUID bruna;

    @DynamicPropertySource
    static void configure(DynamicPropertyRegistry properties) throws IOException {
        jwksServer = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        jwksServer.createContext("/jwks", exchange -> {
            byte[] response = new JWKSet(SIGNING_KEY.toPublicJWK()).toString()
                    .getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, response.length);
            try (var output = exchange.getResponseBody()) {
                output.write(response);
            }
        });
        jwksServer.start();
        properties.add("lorebook.auth.issuer", () -> ISSUER);
        properties.add("lorebook.ai.request-limit", () -> 3);
        properties.add("lorebook.ai.config-key", () -> "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
        properties.add("lorebook.ai.allow-local-ollama", () -> true);
        properties.add("lorebook.web.allowed-origin", () -> EXPO_WEB_ORIGIN);
        properties.add("lorebook.auth.jwk-set-uri",
                () -> "http://127.0.0.1:" + jwksServer.getAddress().getPort() + "/jwks");
        properties.add("spring.datasource.url", () -> System.getenv("LOREBOOK_TEST_DB_URL"));
        properties.add("spring.datasource.username", () -> System.getenv("LOREBOOK_TEST_DB_USER"));
        properties.add("spring.datasource.password", () -> System.getenv("LOREBOOK_TEST_DB_PASSWORD"));
    }

    @AfterAll
    static void stopAuthServer() {
        if (jwksServer != null) {
            jwksServer.stop(0);
        }
    }

    @BeforeEach
    void createFixtures() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        alice = UUID.randomUUID();
        bruna = UUID.randomUUID();
        insertProject(alice, "Mar de Vidro");
        insertProject(bruna, "A Cidade do Sol");
        chatProvider.calls.clear();
        chatProvider.modelsUsed.clear();
        chatProvider.responses.clear();
    }

    @Test
    void eachAccountSeesOnlyItsProjects() throws Exception {
        mvc.perform(get(PATH)
                        .param("ownerId", bruna.toString())
                        .header(HttpHeaders.ORIGIN, EXPO_WEB_ORIGIN)
                        .header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, EXPO_WEB_ORIGIN))
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].title").value("Mar de Vidro"))
                .andExpect(jsonPath("$[0].id").isString())
                .andExpect(jsonPath("$[0].updatedAt").isString())
                .andExpect(jsonPath("$[0].ownerUserId").doesNotExist());

        mvc.perform(get(PATH).header(HttpHeaders.AUTHORIZATION, bearer(bruna)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].title").value("A Cidade do Sol"));
    }

    @Test
    void acceptsBrowserPreflightOnlyForTheConfiguredOrigin() throws Exception {
        mvc.perform(options(PATH)
                        .header(HttpHeaders.ORIGIN, EXPO_WEB_ORIGIN)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, EXPO_WEB_ORIGIN))
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_HEADERS, "authorization"));

        mvc.perform(options(PATH + "/" + UUID.randomUUID() + "/chapters")
                        .header(HttpHeaders.ORIGIN, EXPO_WEB_ORIGIN)
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization,content-type"))
                .andExpect(status().isOk())
                .andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, EXPO_WEB_ORIGIN));

        mvc.perform(options(PATH)
                        .header(HttpHeaders.ORIGIN, "https://unrelated.test")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
                        .header(HttpHeaders.ACCESS_CONTROL_REQUEST_HEADERS, "authorization"))
                .andExpect(status().isForbidden());
    }

    @Test
    void aNewAccountReceivesAnEmptyList() throws Exception {
        mvc.perform(get(PATH).header(HttpHeaders.AUTHORIZATION, bearer(UUID.randomUUID())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void grantsAdminFromPostgresAndKeepsForeignManuscriptsPrivate() throws Exception {
        String admin = bearer(alice);
        String author = bearer(bruna);
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("USER"));
        mvc.perform(get("/api/admin/users").header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isForbidden());
        grantAdmin(alice);
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value("ADMIN"));

        String project = createProject(author);
        String chapter = createChapter(author, project + "/chapters", "Título do capítulo privado");
        mvc.perform(put(chapter).header(HttpHeaders.AUTHORIZATION, author).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"status":"Concluído","content":"Texto do manuscrito privado."}
                                """))
                .andExpect(status().isOk());

        mvc.perform(get("/api/admin/users").header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
        mvc.perform(get("/api/admin/users/" + bruna).header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.user.id").value(bruna.toString()))
                .andExpect(jsonPath("$.projects[?(@.title == 'Nova obra')].chapters").value(1))
                .andExpect(jsonPath("$.projects[*].content").doesNotExist())
                .andExpect(result -> {
                    String json = result.getResponse().getContentAsString();
                    org.junit.jupiter.api.Assertions.assertFalse(json.contains("capítulo privado"));
                    org.junit.jupiter.api.Assertions.assertFalse(json.contains("manuscrito privado"));
                });
        mvc.perform(get("/api/admin/diagnostics").header(HttpHeaders.AUTHORIZATION, admin))
                .andExpect(status().isOk()).andExpect(jsonPath("$.users").value(2));

        mvc.perform(get("/api/admin/users/" + alice).header(HttpHeaders.AUTHORIZATION, author)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/diagnostics").header(HttpHeaders.AUTHORIZATION, author)).andExpect(status().isForbidden());
        mvc.perform(get(project + "/chapters").header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isNotFound());
        mvc.perform(get(chapter).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isNotFound());
        mvc.perform(delete(chapter).header(HttpHeaders.AUTHORIZATION, admin)).andExpect(status().isNotFound());
    }

    @Test
    void disablesAndReactivatesExistingSessionsWithoutChangingAdminAccounts() throws Exception {
        String adminToken = bearer(alice);
        String author = bearer(bruna);
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, adminToken)).andExpect(status().isOk());
        grantAdmin(alice);
        String project = createProject(author);
        String disable = "{\"status\":\"DISABLED\"}";

        mvc.perform(put(adminStatus(bruna)).header(HttpHeaders.AUTHORIZATION, author)
                        .contentType(MediaType.APPLICATION_JSON).content(disable)).andExpect(status().isForbidden());
        mvc.perform(put(adminStatus(alice)).header(HttpHeaders.AUTHORIZATION, adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(disable)).andExpect(status().isForbidden());

        UUID anotherAdmin = UUID.randomUUID();
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, bearer(anotherAdmin))).andExpect(status().isOk());
        grantAdmin(anotherAdmin);
        mvc.perform(put(adminStatus(anotherAdmin)).header(HttpHeaders.AUTHORIZATION, adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(disable)).andExpect(status().isForbidden());

        mvc.perform(put(adminStatus(bruna)).header(HttpHeaders.AUTHORIZATION, adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content(disable)).andExpect(status().isNoContent());
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, author)).andExpect(status().isForbidden());
        mvc.perform(get(PATH).header(HttpHeaders.AUTHORIZATION, author)).andExpect(status().isForbidden());
        mvc.perform(delete(project).header(HttpHeaders.AUTHORIZATION, author)).andExpect(status().isForbidden());
        mvc.perform(get("/api/admin/users/" + bruna).header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.user.status").value("DISABLED"));

        mvc.perform(put(adminStatus(bruna)).header(HttpHeaders.AUTHORIZATION, adminToken)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"status\":\"ACTIVE\"}")).andExpect(status().isNoContent());
        mvc.perform(get(project).header(HttpHeaders.AUTHORIZATION, author))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Nova obra"));
    }

    private void grantAdmin(UUID id) {
        jdbc.sql("UPDATE lorebook.accounts SET role = 'ADMIN' WHERE user_id = :id").param("id", id).update();
    }

    private static String adminStatus(UUID id) {
        return "/api/admin/users/" + id + "/status";
    }

    @Test
    void createsEditsAndDeletesOnlineProjectsAndChapters() throws Exception {
        String owner = bearer(alice);
        String other = bearer(bruna);
        String project = createProject(owner);
        String chapters = project + "/chapters";
        String first = createChapter(owner, chapters, "Chegada");
        String second = createChapter(owner, chapters, "Partida");

        mvc.perform(put(first).header(HttpHeaders.AUTHORIZATION, owner).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":" A chegada ","status":"Concluído","content":"Um pequeno texto."}
                                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("A chegada"))
                .andExpect(jsonPath("$.words").value(3));
        mvc.perform(get(first).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content").value("Um pequeno texto."));
        mvc.perform(put(project).header(HttpHeaders.AUTHORIZATION, owner).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Obra revisada","genre":"Aventura"}
                                """))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Obra revisada"))
                .andExpect(jsonPath("$.chapters").value(2)).andExpect(jsonPath("$.progress").value(50));
        mvc.perform(get(project).header(HttpHeaders.AUTHORIZATION, other)).andExpect(status().isNotFound());
        mvc.perform(delete(first).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isNoContent());
        mvc.perform(get(chapters).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].number").value(2));
        mvc.perform(delete(project).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isNoContent());
        mvc.perform(get(second).header(HttpHeaders.AUTHORIZATION, owner)).andExpect(status().isNotFound());
        String secondId = second.substring(second.lastIndexOf('/') + 1);
        Integer remaining = jdbc.sql("SELECT count(*) FROM lorebook.chapters WHERE id = :id")
                .param("id", UUID.fromString(secondId)).query(Integer.class).single();
        org.junit.jupiter.api.Assertions.assertEquals(0, remaining);
    }

    @Test
    void rejectsForeignWritesAndInvalidContent() throws Exception {
        String owner = bearer(alice);
        String other = bearer(bruna);
        String project = createProject(owner);
        String chapters = project + "/chapters";
        String chapter = createChapter(owner, chapters, "Chegada");
        String replacement = """
                {"title":"Alterado","status":"Revisão","content":"Texto revisado"}
                """;

        mvc.perform(get(chapters).header(HttpHeaders.AUTHORIZATION, other)).andExpect(status().isNotFound());
        mvc.perform(get(chapter).header(HttpHeaders.AUTHORIZATION, other)).andExpect(status().isNotFound());
        mvc.perform(put(project).header(HttpHeaders.AUTHORIZATION, other).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Alterado\"}")).andExpect(status().isNotFound());
        mvc.perform(delete(project).header(HttpHeaders.AUTHORIZATION, other)).andExpect(status().isNotFound());
        mvc.perform(post(chapters).header(HttpHeaders.AUTHORIZATION, other).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Invasão\"}")).andExpect(status().isNotFound());
        mvc.perform(put(chapter).header(HttpHeaders.AUTHORIZATION, other).contentType(MediaType.APPLICATION_JSON)
                        .content(replacement)).andExpect(status().isNotFound());
        mvc.perform(delete(chapter).header(HttpHeaders.AUTHORIZATION, other)).andExpect(status().isNotFound());
        mvc.perform(put(chapter).header(HttpHeaders.AUTHORIZATION, owner).contentType(MediaType.APPLICATION_JSON)
                        .content(replacement.replace("Revisão", "Inválido")))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Status inválido."));
        mvc.perform(post(PATH).header(HttpHeaders.AUTHORIZATION, owner).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"   \"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.message").value("Informe um título."));
        mvc.perform(get(chapter).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Chegada"));
    }

    private String createProject(String token) throws Exception {
        MvcResult result = mvc.perform(post(PATH).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content("""
                                {"title":" Nova obra ","genre":"Fantasia"}
                                """))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.title").value("Nova obra"))
                .andExpect(jsonPath("$.progress").value(0)).andReturn();
        return PATH + "/" + JsonPath.read(result.getResponse().getContentAsString(), "$.id");
    }

    private String createChapter(String token, String chapters, String title) throws Exception {
        MvcResult result = mvc.perform(post(chapters).header(HttpHeaders.AUTHORIZATION, token)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"title\":\"" + title + "\"}"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("Rascunho")).andReturn();
        return chapters + "/" + JsonPath.read(result.getResponse().getContentAsString(), "$.id");
    }

    @Test
    void syncRetriesKeepTheSameResultAndPreserveBothManuscripts() throws Exception {
        String owner = bearer(alice);
        String foreign = bearer(bruna);
        String id = UUID.randomUUID().toString();
        String path = "/api/sync/projects/" + id;
        String initial = syncBody(UUID.randomUUID(), 0, "Obra vinculada", "Primeiro rascunho");
        pushSync(path, owner, initial).andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        pushSync(path, owner, initial).andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(get(path).param("knownRevision", "1").header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isNoContent());
        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, foreign)).andExpect(status().isNotFound());
        pushSync(path, foreign, syncBody(UUID.randomUUID(), 0, "Tentativa", "Alheio"))
                .andExpect(status().isNotFound());
        pushSync(path, owner, syncBody(UUID.randomUUID(), 1, "Obra vinculada", "Versão do computador"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.conflict").value(false))
                .andExpect(jsonPath("$.revision").value(2));

        String conflict = syncBody(UUID.randomUUID(), 1, "Obra vinculada", "Versão offline do celular");
        var receipt = pushSync(path, owner, conflict).andExpect(status().isOk())
                .andExpect(jsonPath("$.conflict").value(true)).andReturn();
        String copy = JsonPath.read(receipt.getResponse().getContentAsString(), "$.copyId");
        pushSync(path, owner, conflict).andExpect(status().isOk()).andExpect(jsonPath("$.copyId").value(copy));
        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.manuscript.chapters[0].content").value("Versão do computador"));
        mvc.perform(get("/api/sync/projects/" + copy).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.manuscript.title").value("Obra vinculada (conflito)"))
                .andExpect(jsonPath("$.manuscript.chapters[0].content").value("Versão offline do celular"));

        String deletion = syncBody(UUID.randomUUID(), 1, null, null);
        pushSync(path, owner, deletion).andExpect(status().isOk()).andExpect(jsonPath("$.conflict").value(true))
                .andExpect(jsonPath("$.deleted").value(false));
        pushSync(path, owner, syncBody(UUID.randomUUID(), 2, null, null))
                .andExpect(status().isOk()).andExpect(jsonPath("$.deleted").value(true));
        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(3)).andExpect(jsonPath("$.manuscript").isEmpty());
    }

    @Test
    void onlineChapterSaveProtectsARevisionUpdatedBySync() throws Exception {
        String owner = bearer(alice);
        String id = UUID.randomUUID().toString();
        String sync = "/api/sync/projects/" + id;
        pushSync(sync, owner, syncBody(UUID.randomUUID(), 0, "Obra", "Original")).andExpect(status().isOk());
        String chapters = PATH + "/" + id + "/chapters";
        var list = mvc.perform(get(chapters).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].revision").value(1)).andReturn();
        String chapterId = JsonPath.read(list.getResponse().getContentAsString(), "$[0].id");
        pushSync(sync, owner, syncBody(UUID.randomUUID(), 1, "Obra", "Celular chegou primeiro")).andExpect(status().isOk());
        String body = """
                {"status":"Rascunho","content":"Desktop editou uma revisão antiga","expectedRevision":1,"operationId":"%s"}
                """.formatted(UUID.randomUUID());
        var saved = pushSync(chapters + "/" + chapterId, owner, body)
                .andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Capítulo (conflito)"))
                .andExpect(jsonPath("$.original.id").value(chapterId))
                .andExpect(jsonPath("$.original.content").value("Celular chegou primeiro")).andReturn();
        String copyId = JsonPath.read(saved.getResponse().getContentAsString(), "$.id");
        pushSync(chapters + "/" + chapterId, owner, body).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(copyId));
        mvc.perform(get(chapters).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void savesPrivatePlanningAndAcceptsOlderChapterOnlySnapshots() throws Exception {
        String owner = bearer(alice);
        String project = UUID.randomUUID().toString();
        String path = "/api/sync/v2/projects/" + project;
        String body = """
                {"operationId":"%s","baseRevision":0,"manuscript":{"title":"Minha obra","genre":"","chapters":[],
                 "planning":[
                  {"id":"character1","kind":"character","title":"Nara","text":"Mapeia a cidade","goal":"Encontrar o porto"},
                  {"id":"note1","kind":"note","title":"Ideia","text":"Abrir com uma carta"},
                  {"id":"canon1","kind":"canon","title":"Lei das marés","text":"O porto fecha ao amanhecer","category":"Regra"}
                 ]}}
                """.formatted(UUID.randomUUID());
        pushSync(path, owner, body).andExpect(status().isOk());
        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.manuscript.planning[0].goal").value("Encontrar o porto"))
                .andExpect(jsonPath("$.manuscript.planning[1].text").value("Abrir com uma carta"))
                .andExpect(jsonPath("$.manuscript.planning[2].category").value("Regra"));
        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, bearer(bruna))).andExpect(status().isNotFound());
        pushSync(path, owner, body.replace("Regra", "Desconhecida").replaceAll(
                "\"operationId\":\"[^\"]+\"", "\"operationId\":\"" + UUID.randomUUID() + "\""))
                .andExpect(status().isBadRequest());
        pushSync("/api/sync/projects/" + project, owner, syncBody(UUID.randomUUID(), 1, "Novo nome", "Novo capítulo"))
                .andExpect(status().isOk());
        mvc.perform(get(path).header(HttpHeaders.AUTHORIZATION, owner))
                .andExpect(status().isOk()).andExpect(jsonPath("$.manuscript.title").value("Novo nome"))
                .andExpect(jsonPath("$.manuscript.planning.length()").value(3));
    }

    @Test
    void bonusDeBoasVindasApareceUmaVezNoExtrato() throws Exception {
        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(get("/api/credits").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(20))
                    .andExpect(jsonPath("$.entries.length()").value(1))
                    .andExpect(jsonPath("$.entries[0].source").value("WELCOME"));
        }
    }

    @Test
    void pedidoIdempotenteGuardaPrecoConfirmaUmaVezEProtegeDono() throws Exception {
        UUID id = UUID.randomUUID();
        mvc.perform(get("/api/credits/packages").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.paymentMode").value("simulated"))
                .andExpect(jsonPath("$.packages.length()").value(3));
        submitPurchase(id, "credits-50", false).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING")).andExpect(jsonPath("$.balance").value(20))
                .andExpect(jsonPath("$.payment.qrExample").value("EXEMPLO-" + id));
        jdbc.sql("UPDATE lorebook.credit_packages SET price_cents = 590, credits = 60 WHERE code = 'credits-50'").update();
        submitPurchase(id, "credits-50", false).andExpect(status().isOk())
                .andExpect(jsonPath("$.priceCents").value(490)).andExpect(jsonPath("$.credits").value(50));
        mvc.perform(get("/api/credits/orders/" + id).header(HttpHeaders.AUTHORIZATION, bearer(bruna)))
                .andExpect(status().isNotFound());

        payments.confirm(new Confirmation("simulated:" + id, 590, true));
        orderStatus(id).andExpect(jsonPath("$.status").value("PENDING")).andExpect(jsonPath("$.balance").value(20));
        payments.confirm(new Confirmation("simulated:" + id, 490, true));
        payments.confirm(new Confirmation("simulated:" + id, 490, true));
        orderStatus(id).andExpect(jsonPath("$.status").value("PAID")).andExpect(jsonPath("$.balance").value(70));
        assertEquals(1L, jdbc.sql("SELECT count(*) FROM lorebook.ai_credit_grants WHERE order_id = :id")
                .param("id", id).query(Long.class).single());
    }

    @Test
    void pagamentoRecusadoOuExpiradoNaoCredita() throws Exception {
        UUID refused = UUID.randomUUID();
        submitPurchase(refused, "credits-50", true).andExpect(status().isOk());
        payments.confirm(new Confirmation("simulated:" + refused, 490, false));
        orderStatus(refused).andExpect(jsonPath("$.status").value("DECLINED")).andExpect(jsonPath("$.balance").value(20));
        UUID expired = UUID.randomUUID();
        submitPurchase(expired, "credits-50", false).andExpect(status().isOk());
        jdbc.sql("""
                UPDATE lorebook.credit_orders SET created_at = now() - INTERVAL '16 minutes',
                    expires_at = now() - INTERVAL '1 minute' WHERE id = :id
                """).param("id", expired).update();
        payments.confirm(new Confirmation("simulated:" + expired, 490, true));
        orderStatus(expired).andExpect(jsonPath("$.status").value("EXPIRED")).andExpect(jsonPath("$.balance").value(20));
    }

    @Test
    void administraPacotesERespeitaOLimiteDiarioAoConfirmar() throws Exception {
        UUID admin = UUID.randomUUID();
        jdbc.sql("INSERT INTO lorebook.accounts (user_id, role) VALUES (:id, 'ADMIN')").param("id", admin).update();
        String packages = "/api/admin/credits/packages";
        mvc.perform(get(packages).header(HttpHeaders.AUTHORIZATION, bearer(alice))).andExpect(status().isForbidden());
        mvc.perform(get(packages).header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(3));
        mvc.perform(put(packages + "/credits-150").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("{\"active\":false}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.active").value(false));
        submitPurchase(UUID.randomUUID(), "credits-150", false).andExpect(status().isBadRequest());
        List<UUID> submitted = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            UUID id = UUID.randomUUID();
            submitPurchase(id, "credits-50", false).andExpect(status().isOk());
            submitted.add(id);
        }
        for (UUID id : submitted) payments.confirm(new Confirmation("simulated:" + id, 490, true));
        orderStatus(submitted.getLast()).andExpect(jsonPath("$.status").value("DECLINED"))
                .andExpect(jsonPath("$.balance").value(270));
        submitPurchase(UUID.randomUUID(), "credits-50", false).andExpect(status().isTooManyRequests());
    }

    private org.springframework.test.web.servlet.ResultActions submitPurchase(UUID id, String code, boolean simulateDecline)
            throws Exception {
        return mvc.perform(post("/api/credits/orders").header(HttpHeaders.AUTHORIZATION, bearer(alice))
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"orderId":"%s","packageCode":"%s","simulateDecline":%s}
                """.formatted(id, code, simulateDecline)));
    }

    private org.springframework.test.web.servlet.ResultActions orderStatus(UUID id) throws Exception {
        return mvc.perform(get("/api/credits/orders/" + id).header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk());
    }

    @Test
    void creditsAndChatStayPrivateAndSettleOnlyOnce() throws Exception {
        UUID admin = UUID.randomUUID();
        jdbc.sql("INSERT INTO lorebook.accounts (user_id, role) VALUES (:id, 'ADMIN')").param("id", admin).update();
        String integration = "/api/admin/ai";
        String credits = "/api/admin/users/" + alice + "/credits";
        String chat = PATH + "/" + workOf(alice) + "/ai/chat";
        String anotherWork = PATH + "/" + workOf(bruna) + "/ai/chat";
        String grant = """
                {"id":"%s","credits":2,"reason":"Teste do chat"}
                """.formatted(UUID.randomUUID());

        mvc.perform(get(chat).header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.available").value(false));
        mvc.perform(get(integration).header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isForbidden());
        mvc.perform(post(credits).header(HttpHeaders.AUTHORIZATION, bearer(alice))
                .contentType(MediaType.APPLICATION_JSON).content(grant)).andExpect(status().isForbidden());
        mvc.perform(get(chat).header(HttpHeaders.AUTHORIZATION, bearer(admin))).andExpect(status().isNotFound());
        mvc.perform(get(anotherWork).header(HttpHeaders.AUTHORIZATION, bearer(alice))).andExpect(status().isNotFound());
        mvc.perform(put(integration).header(HttpHeaders.AUTHORIZATION, bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(true));
        jdbc.sql("""
                INSERT INTO lorebook.ai_chat_requests (id, user_id, project_id, status, model, credits, created_at)
                VALUES (gen_random_uuid(), :user, :project, 'CHARGED', 'historical', 20, now() - INTERVAL '2 days')
                """).param("user", alice).param("project", workOf(alice)).update();
        sendChat(chat, UUID.randomUUID(), "Sem saldo", "").andExpect(status().isPaymentRequired());

        for (int repeat = 0; repeat < 2; repeat++) {
            mvc.perform(post(credits).header(HttpHeaders.AUTHORIZATION, bearer(admin))
                    .contentType(MediaType.APPLICATION_JSON).content(grant))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(2));
        }

        chatProvider.responses.add(new Completion("Sugestão privada", 14, 18));
        chatProvider.responses.add(new WorkChatProvider.Failure(WorkChatProvider.FailureReason.PROVIDER_LIMIT));
        chatProvider.responses.add(new Completion("Uma segunda sugestão", 25, 20));
        UUID request = UUID.randomUUID();
        sendChat(chat, request, "Pergunta privada", "Trecho escolhido manualmente")
                .andExpect(status().isOk()).andExpect(jsonPath("$.turns[0].reply").value("Sugestão privada"))
                .andExpect(jsonPath("$.balance").value(1));
        sendChat(chat, request, "Pergunta privada", "Trecho escolhido manualmente")
                .andExpect(status().isOk()).andExpect(jsonPath("$.turns.length()").value(1))
                .andExpect(jsonPath("$.balance").value(1));

        UUID failed = UUID.randomUUID();
        sendChat(chat, failed, "Pedido com falha", "").andExpect(status().isTooManyRequests());
        sendChat(chat, failed, "Pedido com falha", "").andExpect(status().isConflict());
        mvc.perform(get("/api/credits").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(1))
                .andExpect(jsonPath("$.entries[?(@.kind == 'REFUNDED')].kind").value("REFUNDED"))
                .andExpect(jsonPath("$.entries[0].model").doesNotExist());

        sendChat(chat, UUID.randomUUID(), "Continue a conversa", "")
                .andExpect(status().isOk()).andExpect(jsonPath("$.turns.length()").value(2))
                .andExpect(jsonPath("$.balance").value(0));
        sendChat(chat, UUID.randomUUID(), "Exceder o teto de uso", "")
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("LIMIT"));
        assertEquals(3, chatProvider.calls.size());
        assertEquals("Pergunta privada\n\nContexto anexado pelo autor\n---\nTrecho escolhido manualmente\n---",
                chatProvider.calls.getFirst().getLast().content());
        assertEquals(List.of("Pergunta privada", "Sugestão privada", "Continue a conversa"),
                chatProvider.calls.getLast().subList(2, 5).stream().map(Message::content).toList());

        mvc.perform(get(credits).header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(0))
                .andExpect(jsonPath("$.entries[?(@.kind == 'REFUNDED')].failure").value("PROVIDER_LIMIT"))
                .andExpect(jsonPath("$.entries[0].question").doesNotExist())
                .andExpect(jsonPath("$.entries[0].reply").doesNotExist());
        mvc.perform(delete(chat).header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.turns.length()").value(0))
                .andExpect(jsonPath("$.balance").value(0));
    }

    @Test
    void searchesOnlyMatchingPassagesFromTheAuthorizedWorkAndRefreshesOnEdit() throws Exception {
        UUID admin = UUID.randomUUID();
        jdbc.sql("INSERT INTO lorebook.accounts (user_id, role) VALUES (:id, 'ADMIN')").param("id", admin).update();
        UUID project = workOf(alice);
        String chat = PATH + "/" + project + "/ai/chat";
        String credits = "/api/admin/users/" + alice + "/credits";
        mvc.perform(get(chat).header(HttpHeaders.AUTHORIZATION, bearer(alice))).andExpect(status().isOk());
        mvc.perform(put("/api/admin/ai").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
                .andExpect(status().isOk());
        mvc.perform(post(credits).header(HttpHeaders.AUTHORIZATION, bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"id":"%s","credits":3,"reason":"Teste de busca"}
                """.formatted(UUID.randomUUID()))).andExpect(status().isOk());

        insertSearchChapter(project, 1, "Alvorecer", "Álvaro esperava navios. Um marinheiro ficou no porto.");
        String passage = "No último suspiro, Álvaro fechou os olhos nos braços de Lia.";
        insertSearchChapter(project, 7, "As cinzas do porto",
                "Segredo de abertura. " + "As ondas batiam nas pedras. ".repeat(90) + passage);
        insertSearchChapter(workOf(bruna), 8, "Obra alheia", "Álvaro morreu guardando o segredo alheio.");
        chatProvider.responses.add(new Completion("No capítulo 7, As cinzas do porto.", 69, 12));
        chatProvider.responses.add(new Completion("Preciso de um trecho para confirmar.", 20, 12));
        chatProvider.responses.add(new Completion("Não encontrei essa morte nos capítulos.", 20, 12));

        String question = "Em qual capítulo Alvaro morreu?";
        UUID request = UUID.randomUUID();
        sendChat(chat, request, question, "", true).andExpect(status().isOk())
                .andExpect(jsonPath("$.turns[0].sources.length()").value(1))
                .andExpect(jsonPath("$.turns[0].sources[0].number").value(7))
                .andExpect(jsonPath("$.turns[0].sources[0].chapterKey").value("chapter-7"))
                .andExpect(jsonPath("$.turns[0].sources[0].title").value("As cinzas do porto"));
        var messages = chatProvider.calls.getFirst();
        String sent = messages.getLast().content();
        assertTrue(sent.contains(passage));
        assertFalse(sent.contains("Segredo de abertura"));
        assertFalse(sent.contains("Alvorecer"));
        assertFalse(sent.contains("segredo alheio"));
        assertEquals(3, messages.size());
        assertTrue(messages.get(1).content().startsWith("FICHA DA OBRA"));
        assertFalse(messages.get(1).content().contains("Obra alheia"));
        assertTrue(sent.length() < 1200);

        mvc.perform(get(chat).header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.turns[0].sources[0].number").value(7));
        sendChat(chat, request, question, "", true).andExpect(status().isOk())
                .andExpect(jsonPath("$.balance").value(22));
        UUID withoutSearch = UUID.randomUUID();
        sendChat(chat, withoutSearch, question, "", false).andExpect(status().isOk())
                .andExpect(jsonPath("$.turns[?(@.id == '%s')].sources[*]", withoutSearch).isEmpty());
        assertEquals(question, chatProvider.calls.getLast().getLast().content());

        jdbc.sql("UPDATE lorebook.chapters SET content = 'Álvaro voltou para casa.' WHERE project_id = :project AND number = 7")
                .param("project", project).update();
        // Sem trecho correspondente, a conversa segue sem recusa e sem fontes.
        UUID withoutPassage = UUID.randomUUID();
        sendChat(chat, withoutPassage, question, "", true).andExpect(status().isOk())
                .andExpect(jsonPath("$.turns[?(@.id == '%s')].sources[*]", withoutPassage).isEmpty())
                .andExpect(jsonPath("$.balance").value(20));
        assertFalse(chatProvider.calls.getLast().getLast().content().contains("Trecho de Capítulo"));
        assertEquals(3, chatProvider.calls.size());
    }

    @Test
    void editorActionReturnsCleanSuggestionChargesAndRefundsWhenProviderFails() throws Exception {
        UUID admin = UUID.randomUUID();
        jdbc.sql("INSERT INTO lorebook.accounts (user_id, role) VALUES (:id, 'ADMIN')").param("id", admin).update();
        UUID project = workOf(alice);
        String actions = PATH + "/" + project + "/ai/actions";
        mvc.perform(get("/api/me").header(HttpHeaders.AUTHORIZATION, bearer(alice))).andExpect(status().isOk());
        mvc.perform(put("/api/admin/ai").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("{\"enabled\":true}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/admin/users/" + alice + "/credits").header(HttpHeaders.AUTHORIZATION, bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("""
                {"id":"%s","credits":2,"reason":"Teste do editor"}
                """.formatted(UUID.randomUUID()))).andExpect(status().isOk());
        jdbc.sql("""
                INSERT INTO lorebook.ai_chat_requests (id, user_id, project_id, status, model, credits, created_at)
                VALUES (gen_random_uuid(), :user, :project, 'CHARGED', 'historical', 20, now() - INTERVAL '2 days')
                """).param("user", alice).param("project", project).update();
        chatProvider.responses.add(new Completion("Aqui está o trecho reescrito:\n\nO vento cortava como lâmina.", 40, 12));
        chatProvider.responses.add(new WorkChatProvider.Failure(WorkChatProvider.FailureReason.TIMEOUT));

        sendAction(actions, alice, "rewrite", "O vento frio cortava o rosto.").andExpect(status().isOk())
                .andExpect(jsonPath("$.suggestion").value("O vento cortava como lâmina."))
                .andExpect(jsonPath("$.price").value(1)).andExpect(jsonPath("$.balance").value(1));
        var messages = chatProvider.calls.getLast();
        assertTrue(messages.get(1).content().startsWith("FICHA DA OBRA"));
        assertTrue(messages.getLast().content().contains("Trecho selecionado:\n---\nO vento frio cortava o rosto."));

        sendAction(actions, alice, "rewrite", "Outro trecho.").andExpect(status().isServiceUnavailable());
        mvc.perform(get("/api/credits").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(1))
                .andExpect(jsonPath("$.entries[?(@.action == 'rewrite' && @.kind == 'CHARGED')].kind").value("CHARGED"))
                .andExpect(jsonPath("$.entries[?(@.action == 'rewrite' && @.kind == 'REFUNDED')].kind").value("REFUNDED"));
        // O resumo do gráfico conta só o que foi cobrado: o estorno não entra.
        mvc.perform(get("/api/credits/summary").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.days.length()").value(7))
                .andExpect(jsonPath("$.editorCredits").value(1)).andExpect(jsonPath("$.chatCredits").value(0))
                .andExpect(jsonPath("$.purchasedCredits").value(0));
        mvc.perform(get("/api/credits/summary")).andExpect(status().isUnauthorized());

        sendAction(actions, alice, "continue", "").andExpect(status().isPaymentRequired())
                .andExpect(jsonPath("$.code").value("BALANCE"));
        sendAction(PATH + "/" + workOf(bruna) + "/ai/actions", alice, "rewrite", "Trecho alheio.")
                .andExpect(status().isNotFound());
        sendAction(actions, alice, "apagar-tudo", "Trecho.").andExpect(status().isBadRequest());
        assertEquals(2, chatProvider.calls.size());
    }

    private org.springframework.test.web.servlet.ResultActions sendAction(String path, UUID user, String action,
                                                                           String selection) throws Exception {
        String body = """
                {"requestId":"%s","action":"%s","chapterTitle":"Cinzas","before":"Kael parou diante do portão.",
                 "selection":"%s","after":"","instruction":""}
                """.formatted(UUID.randomUUID(), action, selection);
        return mvc.perform(post(path).header(HttpHeaders.AUTHORIZATION, bearer(user))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private void insertSearchChapter(UUID project, int number, String title, String content) {
        jdbc.sql("""
                INSERT INTO lorebook.chapters (project_id, sync_key, number, title, content)
                VALUES (:project, :key, :number, :title, :content)
                """).param("project", project).param("key", "chapter-" + number)
                .param("number", number).param("title", title).param("content", content).update();
    }

    @Test
    void adminCanPersistModelAndLimitAndExternalKeyIsNeverReturned() throws Exception {
        UUID admin = UUID.randomUUID();
        jdbc.sql("INSERT INTO lorebook.accounts (user_id, role) VALUES (:id, 'ADMIN')").param("id", admin).update();
        String integration = "/api/admin/ai";
        String adminToken = bearer(admin);
        String userToken = bearer(alice);

        mvc.perform(post(integration + "/models").header(HttpHeaders.AUTHORIZATION, userToken)
                .contentType(MediaType.APPLICATION_JSON).content("{\"endpoint\":\"https://api.groq.com/openai/v1\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(put(integration).header(HttpHeaders.AUTHORIZATION, userToken)
                .contentType(MediaType.APPLICATION_JSON).content("{\"requestLimit\":1}"))
                .andExpect(status().isForbidden());
        mvc.perform(put(integration).header(HttpHeaders.AUTHORIZATION, adminToken)
                .contentType(MediaType.APPLICATION_JSON).content("{\"requestLimit\":0}"))
                .andExpect(status().isBadRequest());

        mvc.perform(put(integration).header(HttpHeaders.AUTHORIZATION, adminToken).contentType(MediaType.APPLICATION_JSON)
                .content("{\"endpoint\":\"https://api.groq.com/openai/v1/\",\"key\":\"fixture-api-key\",\"model\":\"llama-3.1-8b-instant\",\"requestLimit\":2}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.endpoint").value("https://api.groq.com/openai/v1"))
                .andExpect(jsonPath("$.key").doesNotExist()).andExpect(jsonPath("$.encryptedKey").doesNotExist())
                .andExpect(jsonPath("$.requestLimit").value(2));
        String stored = jdbc.sql("SELECT encrypted_api_key FROM lorebook.ai_chat_settings WHERE singleton")
                .query(String.class).single();
        assertFalse(stored.contains("fixture-api-key"));
        mvc.perform(put(integration).header(HttpHeaders.AUTHORIZATION, adminToken).contentType(MediaType.APPLICATION_JSON)
                .content("{\"endpoint\":\"https://api.deepseek.com\",\"model\":\"deepseek-chat\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(integration).header(HttpHeaders.AUTHORIZATION, adminToken))
                .andExpect(status().isOk()).andExpect(jsonPath("$.model").value("llama-3.1-8b-instant"));

        mvc.perform(put(integration).header(HttpHeaders.AUTHORIZATION, adminToken).contentType(MediaType.APPLICATION_JSON)
                .content("{\"endpoint\":\"http://localhost:11434/v1\",\"model\":\"llama3.2:1b\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.endpoint").value("http://127.0.0.1:11434/v1"))
                .andExpect(jsonPath("$.model").value("llama3.2:1b")).andExpect(jsonPath("$.configured").value(true));

        mvc.perform(get("/api/credits").header(HttpHeaders.AUTHORIZATION, userToken)).andExpect(status().isOk());
        String grant = """
                {"id":"%s","credits":2,"reason":"Teste de configuração"}
                """.formatted(UUID.randomUUID());
        mvc.perform(post("/api/admin/users/" + alice + "/credits").header(HttpHeaders.AUTHORIZATION, adminToken)
                .contentType(MediaType.APPLICATION_JSON).content(grant)).andExpect(status().isOk());
        mvc.perform(put(integration).header(HttpHeaders.AUTHORIZATION, adminToken).contentType(MediaType.APPLICATION_JSON)
                .content("{\"endpoint\":\"\",\"model\":\"gemini-3.8-flash\",\"requestLimit\":1,\"enabled\":true}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.model").value("gemini-3.8-flash"));
        chatProvider.responses.add(new Completion("Resposta", 8, 4));
        String chat = PATH + "/" + workOf(alice) + "/ai/chat";
        sendChat(chat, UUID.randomUUID(), "Olá", "").andExpect(status().isOk());
        sendChat(chat, UUID.randomUUID(), "Limite", "")
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("LIMIT"));
        assertEquals(List.of("gemini-3.8-flash"), chatProvider.modelsUsed);
        assertEquals("gemini-3.8-flash", jdbc.sql("SELECT model FROM lorebook.ai_chat_requests WHERE user_id = :user")
                .param("user", alice).query(String.class).single());
    }

    @Test
    void staleReservationsReturnToTheWalletAndPausedChatSpendsNothing() throws Exception {
        String chat = PATH + "/" + workOf(alice) + "/ai/chat";
        mvc.perform(get(chat).header(HttpHeaders.AUTHORIZATION, bearer(alice))).andExpect(status().isOk());
        jdbc.sql("""
                INSERT INTO lorebook.ai_credit_grants (id, user_id, granted_by, credits, reason)
                VALUES (:id, :user, :user, 1, 'Teste')
                """).param("id", UUID.randomUUID()).param("user", alice).update();
        jdbc.sql("""
                INSERT INTO lorebook.ai_chat_requests (id, user_id, project_id, status, model, credits, created_at)
                VALUES (:id, :user, :project, 'RESERVED', 'gemini-3.5-flash-lite', 1, now() - INTERVAL '3 minutes')
                """).param("id", UUID.randomUUID()).param("user", alice).param("project", workOf(alice)).update();
        mvc.perform(get("/api/credits").header(HttpHeaders.AUTHORIZATION, bearer(alice)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.balance").value(21))
                .andExpect(jsonPath("$.entries[?(@.kind == 'REFUNDED')].kind").value("REFUNDED"));
        assertEquals("TIMEOUT", jdbc.sql("SELECT failure FROM lorebook.ai_chat_requests WHERE user_id = :user")
                .param("user", alice).query(String.class).single());
        sendChat(chat, UUID.randomUUID(), "Chat pausado", "").andExpect(status().isServiceUnavailable());
        assertEquals(0, chatProvider.calls.size());
    }

    private UUID workOf(UUID owner) {
        return jdbc.sql("SELECT id FROM lorebook.projects WHERE owner_user_id = :owner")
                .param("owner", owner).query(UUID.class).single();
    }

    private org.springframework.test.web.servlet.ResultActions sendChat(String path, UUID id, String question,
                                                                         String context) throws Exception {
        return sendChat(path, id, question, context, false);
    }

    private org.springframework.test.web.servlet.ResultActions sendChat(String path, UUID id, String question,
                                                                         String context, boolean search) throws Exception {
        String body = """
                {"requestId":"%s","question":"%s","context":"%s","searchWork":%s}
                """.formatted(id, question, context, search);
        return mvc.perform(post(path).header(HttpHeaders.AUTHORIZATION, bearer(alice))
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private org.springframework.test.web.servlet.ResultActions pushSync(String path, String bearer, String body) throws Exception {
        return mvc.perform(put(path).header(HttpHeaders.AUTHORIZATION, bearer)
                .contentType(MediaType.APPLICATION_JSON).content(body));
    }

    private static String syncBody(UUID operation, int revision, String title, String text) {
        String manuscript = title == null ? "null" : """
                {"title":"%s","genre":"","chapters":[{"key":"ch-1","number":1,"title":"Capítulo","status":"Rascunho","content":"%s"}]}
                """.formatted(title, text);
        return """
                {"operationId":"%s","baseRevision":%d,"manuscript":%s}
                """.formatted(operation, revision, manuscript);
    }

    @Test
    void refusesRequestsWithoutAnAuthenticatedUserToken() throws Exception {
        Date validUntil = Date.from(Instant.now().plusSeconds(300));
        mvc.perform(get(PATH)).andExpect(status().isUnauthorized());

        expectUnauthorized(token(alice.toString(), ISSUER, "authenticated", "authenticated",
                validUntil, newKey()));
        expectUnauthorized(token(alice.toString(), "https://other.test", "authenticated",
                "authenticated", validUntil, SIGNING_KEY));
        expectUnauthorized(token(alice.toString(), ISSUER, "authenticated", "authenticated",
                Date.from(Instant.now().minusSeconds(300)), SIGNING_KEY));
        expectUnauthorized(token(alice.toString(), ISSUER, "authenticated", "authenticated",
                null, SIGNING_KEY));
        expectUnauthorized(token("not-an-account", ISSUER, "authenticated", "authenticated",
                validUntil, SIGNING_KEY));
        expectUnauthorized(token(alice.toString(), ISSUER, "other-audience", "authenticated",
                validUntil, SIGNING_KEY));
        expectUnauthorized(token(alice.toString(), ISSUER, "authenticated", "service_role",
                validUntil, SIGNING_KEY));
    }

    private void expectUnauthorized(String bearerToken) throws Exception {
        mvc.perform(get(PATH).header(HttpHeaders.AUTHORIZATION, bearerToken))
                .andExpect(status().isUnauthorized());
    }

    private void insertProject(UUID owner, String title) {
        jdbc.sql("INSERT INTO lorebook.projects (owner_user_id, title) VALUES (:owner, :title)")
                .param("owner", owner)
                .param("title", title)
                .update();
    }

    private static String bearer(UUID user) throws JOSEException {
        return token(user.toString(), ISSUER, "authenticated", "authenticated",
                Date.from(Instant.now().plusSeconds(300)), SIGNING_KEY);
    }

    private static String token(String subject, String issuer, String audience, String role,
            Date expiration, ECKey signer) throws JOSEException {
        JWTClaimsSet claims = new JWTClaimsSet.Builder()
                .subject(subject)
                .issuer(issuer)
                .audience(audience)
                .claim("role", role)
                .claim("email", subject + "@lorebook.test")
                .claim("user_metadata", Map.of("role", "ADMIN"))
                .expirationTime(expiration)
                .build();
        SignedJWT token = new SignedJWT(
                new JWSHeader.Builder(JWSAlgorithm.ES256)
                        .type(JOSEObjectType.JWT)
                        .keyID(SIGNING_KEY.getKeyID())
                        .build(),
                claims);
        token.sign(new ECDSASigner(signer));
        return "Bearer " + token.serialize();
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class ChatTestConfiguration {
        @Bean
        @Primary
        TestChatProvider testChatProvider() { return new TestChatProvider(); }
    }

    static class TestChatProvider implements WorkChatProvider {
        private final List<List<Message>> calls = new ArrayList<>();
        private final List<String> modelsUsed = new ArrayList<>();
        private final ArrayDeque<Object> responses = new ArrayDeque<>();

        @Override
        public boolean configured() { return true; }

        @Override
        public String model() { return "gemini-3.5-flash-lite"; }

        @Override
        public List<ModelOption> models() { return List.of(new ModelOption(model(), "Rápido"), new ModelOption("gemini-3.8-flash", "Avançado")); }

        @Override
        public Completion answer(String selectedModel, List<Message> messages) {
            modelsUsed.add(selectedModel);
            calls.add(messages);
            Object response = responses.removeFirst();
            if (response instanceof Failure failure) throw failure;
            return (Completion) response;
        }
    }

    private static ECKey newKey() {
        try {
            return new ECKeyGenerator(Curve.P_256).keyID("lorebook-test").generate();
        } catch (JOSEException error) {
            throw new IllegalStateException("Não foi possível criar a chave de teste.", error);
        }
    }
}
